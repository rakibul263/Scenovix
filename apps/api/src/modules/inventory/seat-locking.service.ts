import { createHash, randomBytes, randomUUID } from 'node:crypto';

import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  and,
  asc,
  branches,
  branchSettings,
  eq,
  inArray,
  isNull,
  seatCategories,
  seatHolds,
  seats,
  showtimes,
  showtimeSeats,
  sql,
  systemSettings,
} from '@scenovix/database';
import {
  type CanonicalSeatStateValue,
  type HoldChannelValue,
  InventoryErrorCode,
  type SeatBlockResultDto,
  type SeatHoldGroupDto,
  type SeatHoldStatusValue,
} from '@scenovix/shared';

import { DatabaseService } from '../../database/database.service';
import { InventoryIdempotencyService } from './inventory-idempotency.service';
import {
  type DbTransaction,
  InventoryInitializationService,
} from './inventory-initialization.service';
import { type PostCommitSeatChange, SeatRealtimeService } from './seat-realtime.service';
import { SeatStateMachineService } from './seat-state-machine.service';

export interface HoldConfiguration {
  defaultHoldDurationSeconds: number;
  holdExtensionSeconds: number;
  maxHoldExtensions: number;
  maxSeatsPerBooking: number;
}

export interface LockMutationOutcome<T> {
  result: T;
  replayed: boolean;
  events: Array<{
    eventType: 'seat.held' | 'seat.released' | 'seat.sold' | 'seat.blocked' | 'seat.hold.expired';
    showtimeId: string;
    branchId?: string | null;
    eventVersion: number;
    seats: PostCommitSeatChange[];
  }>;
  auditAction?: {
    action: string;
    resourceType: string;
    resourceId: string;
    branchId?: string | null;
    beforeState?: Record<string, unknown>;
    afterState?: Record<string, unknown>;
  };
}

const DEFAULT_HOLD_CONFIG: HoldConfiguration = {
  defaultHoldDurationSeconds: 300,
  holdExtensionSeconds: 120,
  maxHoldExtensions: 2,
  maxSeatsPerBooking: 10,
};

function getPgErrorCode(error: unknown): { code?: string; constraint?: string } {
  if (!error || typeof error !== 'object') {
    return {};
  }
  const err = error as {
    code?: string;
    constraint?: string;
    cause?: { code?: string; constraint?: string };
  };
  return {
    code: err.code ?? err.cause?.code,
    constraint: err.constraint ?? err.cause?.constraint,
  };
}

@Injectable()
export class SeatLockingService {
  constructor(
    private readonly databaseService: DatabaseService,
    private readonly initializationService: InventoryInitializationService,
    private readonly idempotencyService: InventoryIdempotencyService,
    private readonly stateMachine: SeatStateMachineService,
    private readonly seatRealtimeService: SeatRealtimeService,
  ) {}

  async runWithRetry<T>(
    work: (tx: DbTransaction) => Promise<LockMutationOutcome<T>>,
  ): Promise<LockMutationOutcome<T>> {
    const db = this.databaseService.getClient();
    const maxAttempts = 3;

    for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
      try {
        const outcome = await db.transaction(async (tx) => {
          const result = await work(tx);
          const branchByShowtime = new Map<string, string | null>();
          for (const evt of result.events) {
            let branchId = evt.branchId ?? null;
            if (!branchId && !branchByShowtime.has(evt.showtimeId)) {
              const [showtimeRow] = await tx
                .select({ branchId: showtimes.branchId })
                .from(showtimes)
                .where(eq(showtimes.id, evt.showtimeId))
                .limit(1);
              branchByShowtime.set(evt.showtimeId, showtimeRow?.branchId ?? null);
            }
            branchId = branchId ?? branchByShowtime.get(evt.showtimeId) ?? null;
            evt.branchId = branchId;
            await this.seatRealtimeService.enqueueOutboxWithinTx(tx, evt);
          }
          return result;
        });

        // Emit Socket.IO events strictly AFTER database transaction commits.
        for (const evt of outcome.events) {
          this.seatRealtimeService.emitAfterCommit({ ...evt, outboxEnqueued: true });
        }

        return outcome;
      } catch (error) {
        const { code, constraint } = getPgErrorCode(error);
        const isTransientLockRetry =
          code === '40001' ||
          code === '40P01' ||
          (code === '23505' && constraint === 'inventory_idem_actor_op_key_unique_idx');

        if (isTransientLockRetry && attempt < maxAttempts) {
          continue;
        }

        if (code === '23505' && constraint === 'seat_holds_active_showtime_seat_unique_idx') {
          throw new ConflictException({
            error: InventoryErrorCode.SeatAlreadyHeld,
            message: 'One or more selected seats were concurrently reserved by another request.',
          });
        }

        throw error;
      }
    }

    throw new ConflictException({
      error: InventoryErrorCode.SeatAlreadyHeld,
      message: 'Unable to acquire seat lock due to concurrent contention.',
    });
  }

  async readHoldConfiguration(tx: DbTransaction, branchId: string): Promise<HoldConfiguration> {
    const [[platformRow], [branchSettingRow]] = await Promise.all([
      tx
        .select({ value: systemSettings.value })
        .from(systemSettings)
        .where(eq(systemSettings.key, 'platform.rules'))
        .limit(1),
      tx
        .select({
          defaultHoldDurationSeconds: branchSettings.defaultHoldDurationSeconds,
          maxSeatsPerBooking: branchSettings.maxSeatsPerBooking,
        })
        .from(branchSettings)
        .where(eq(branchSettings.branchId, branchId))
        .limit(1),
    ]);

    const platformVal = (platformRow?.value ?? {}) as {
      defaultHoldDurationSeconds?: number;
      maxSeatsPerBooking?: number;
    };

    const rawDuration =
      branchSettingRow?.defaultHoldDurationSeconds ??
      platformVal.defaultHoldDurationSeconds ??
      DEFAULT_HOLD_CONFIG.defaultHoldDurationSeconds;
    const rawMaxSeats =
      branchSettingRow?.maxSeatsPerBooking ??
      platformVal.maxSeatsPerBooking ??
      DEFAULT_HOLD_CONFIG.maxSeatsPerBooking;

    return {
      defaultHoldDurationSeconds: Math.min(1800, Math.max(60, Number(rawDuration) || 300)),
      holdExtensionSeconds: DEFAULT_HOLD_CONFIG.holdExtensionSeconds,
      maxHoldExtensions: DEFAULT_HOLD_CONFIG.maxHoldExtensions,
      maxSeatsPerBooking: Math.min(20, Math.max(1, Number(rawMaxSeats) || 10)),
    };
  }

  async getDbNow(tx: DbTransaction): Promise<Date> {
    const res = await tx.execute<{ db_now: string | Date }>(sql`SELECT NOW() AS db_now`);
    const raw = res.rows?.[0]?.db_now;
    return raw ? new Date(raw) : new Date();
  }

  async atomicCreateHoldGroup(params: {
    showtimeId: string;
    seatIds: string[];
    actorUserId: string;
    channel: HoldChannelValue;
    idempotencyKey?: string;
    allowedShowtimeStatuses?: string[];
  }): Promise<LockMutationOutcome<SeatHoldGroupDto>> {
    // Sort deterministically before locking to eliminate multi-seat AB-BA deadlocks.
    const sortedSeatIds = Array.from(new Set(params.seatIds)).sort();
    if (sortedSeatIds.length === 0) {
      throw new BadRequestException({
        error: InventoryErrorCode.InvalidSeatSelection,
        message: 'At least one valid seatId must be selected.',
      });
    }

    return this.runWithRetry(async (tx) => {
      const dbNow = await this.getDbNow(tx);

      const idem = await this.idempotencyService.runWithinTransaction<SeatHoldGroupDto>(tx, {
        actorUserId: params.actorUserId,
        operation: `CREATE_HOLD:${params.channel}`,
        idempotencyKey: params.idempotencyKey,
        payload: {
          showtimeId: params.showtimeId,
          seatIds: sortedSeatIds,
          channel: params.channel,
        },
        dbNow,
        execute: async () => {
          const [showtimeRow] = await tx
            .select()
            .from(showtimes)
            .where(eq(showtimes.id, params.showtimeId))
            .limit(1);

          if (!showtimeRow) {
            throw new NotFoundException({
              error: InventoryErrorCode.ShowtimeNotAvailable,
              message: 'Showtime not found.',
            });
          }

          const eligibleStatuses = params.allowedShowtimeStatuses ?? ['PUBLISHED', 'ACTIVE'];
          if (!eligibleStatuses.includes(showtimeRow.status)) {
            throw new ConflictException({
              error: InventoryErrorCode.ShowtimeNotAvailable,
              message: `Showtime is ${showtimeRow.status} and cannot accept holds.`,
            });
          }

          if (showtimeRow.endTime.getTime() <= dbNow.getTime()) {
            throw new ConflictException({
              error: InventoryErrorCode.ShowtimeNotAvailable,
              message: 'Showtime has already ended.',
            });
          }

          const [branchRow] = await tx
            .select({ status: branches.status })
            .from(branches)
            .where(eq(branches.id, showtimeRow.branchId))
            .limit(1);
          if (!branchRow || branchRow.status !== 'ACTIVE') {
            throw new ConflictException({
              error: InventoryErrorCode.ShowtimeNotAvailable,
              message: 'Showtime branch is not active.',
            });
          }

          const cfg = await this.readHoldConfiguration(tx, showtimeRow.branchId);
          if (sortedSeatIds.length > cfg.maxSeatsPerBooking) {
            throw new BadRequestException({
              error: InventoryErrorCode.MaxSeatsExceeded,
              message: `Cannot hold more than ${cfg.maxSeatsPerBooking} seats per request.`,
            });
          }

          // Idempotently ensure inventory is initialized from the pinned showtime layout version.
          const [anyExistingSeat] = await tx
            .select({ id: showtimeSeats.id })
            .from(showtimeSeats)
            .where(eq(showtimeSeats.showtimeId, params.showtimeId))
            .limit(1);
          if (!anyExistingSeat) {
            await this.initializationService.initializeWithinExecutor(tx, params.showtimeId);
          }

          // Acquire deterministic row-level FOR UPDATE locks on requested showtime seats.
          const lockedSeats = await tx
            .select()
            .from(showtimeSeats)
            .where(
              and(
                eq(showtimeSeats.showtimeId, params.showtimeId),
                inArray(showtimeSeats.seatId, sortedSeatIds),
              ),
            )
            .orderBy(asc(showtimeSeats.seatId))
            .for('update');

          if (lockedSeats.length !== sortedSeatIds.length) {
            throw new BadRequestException({
              error: InventoryErrorCode.InvalidSeatSelection,
              message:
                'One or more selected seats do not exist or are non-sellable in this showtime layout version.',
            });
          }

          // Lock any un-released seat_holds for these seats in sorted seatId order.
          const openHoldRows = await tx
            .select()
            .from(seatHolds)
            .where(
              and(
                eq(seatHolds.showtimeId, params.showtimeId),
                inArray(seatHolds.seatId, sortedSeatIds),
                isNull(seatHolds.releasedAt),
              ),
            )
            .orderBy(asc(seatHolds.seatId))
            .for('update');

          const openHoldBySeatId = new Map(openHoldRows.map((h) => [h.seatId, h]));

          const [seatMetaRows, catRows] = await Promise.all([
            tx
              .select({
                id: seats.id,
                seatLabel: seats.seatLabel,
                categoryId: seats.categoryId,
              })
              .from(seats)
              .where(inArray(seats.id, sortedSeatIds)),
            tx.select().from(seatCategories),
          ]);
          const seatMetaMap = new Map(seatMetaRows.map((s) => [s.id, s]));
          const catMap = new Map(catRows.map((c) => [c.id, c]));

          const reclaimedHoldIds: string[] = [];
          const reclaimedSeatsForEvent: Array<{
            seatId: string;
            seatLabel: string;
            version: number;
          }> = [];

          for (const inv of lockedSeats) {
            const label =
              inv.seatLabelSnapshot ?? seatMetaMap.get(inv.seatId)?.seatLabel ?? inv.seatId;
            const normalizedState = this.stateMachine.normalizeState(inv.status);
            const openHold = openHoldBySeatId.get(inv.seatId);

            if (normalizedState === 'SOLD') {
              throw new ConflictException({
                error: InventoryErrorCode.SeatAlreadySold,
                message: `Seat ${label} is already sold.`,
              });
            }
            if (normalizedState === 'BLOCKED') {
              throw new ConflictException({
                error: InventoryErrorCode.SeatBlocked,
                message: `Seat ${label} is administratively blocked.`,
              });
            }
            if (normalizedState === 'UNAVAILABLE') {
              throw new ConflictException({
                error: InventoryErrorCode.SeatUnavailable,
                message: `Seat ${label} is unavailable.`,
              });
            }

            if (normalizedState === 'HELD' || openHold) {
              if (openHold && openHold.expiresAt.getTime() <= dbNow.getTime()) {
                // Overdue hold reclamation inside atomic row lock.
                reclaimedHoldIds.push(openHold.id);
                reclaimedSeatsForEvent.push({
                  seatId: inv.seatId,
                  seatLabel: label,
                  version: inv.version,
                });
              } else {
                throw new ConflictException({
                  error: InventoryErrorCode.SeatAlreadyHeld,
                  message: `Seat ${label} is already held.`,
                });
              }
            }
          }

          if (reclaimedHoldIds.length > 0) {
            await tx
              .update(seatHolds)
              .set({
                status: 'EXPIRED',
                releasedAt: dbNow,
              })
              .where(inArray(seatHolds.id, reclaimedHoldIds));

            await tx
              .update(showtimeSeats)
              .set({ status: 'AVAILABLE' })
              .where(
                and(
                  eq(showtimeSeats.showtimeId, params.showtimeId),
                  inArray(
                    showtimeSeats.seatId,
                    reclaimedSeatsForEvent.map((s) => s.seatId),
                  ),
                ),
              );
          }

          const holdGroupId = randomUUID();
          const rawHoldToken = randomBytes(32).toString('hex');
          const tokenHash = createHash('sha256').update(rawHoldToken).digest('hex');
          const redactedTokenRef = `sh_${tokenHash.slice(0, 16)}`;

          const expiresAt = new Date(dbNow.getTime() + cfg.defaultHoldDurationSeconds * 1000);
          const maxExpiresAt = new Date(
            dbNow.getTime() + cfg.defaultHoldDurationSeconds * 2 * 1000,
          );

          const insertedHolds = await tx
            .insert(seatHolds)
            .values(
              lockedSeats.map((inv) => ({
                holdGroupId,
                showtimeId: params.showtimeId,
                seatId: inv.seatId,
                showtimeSeatId: inv.id,
                branchId: showtimeRow.branchId,
                actorUserId: params.actorUserId,
                customerId: params.channel === 'ONLINE' ? params.actorUserId : null,
                heldByEmployeeId: params.channel === 'POS' ? params.actorUserId : null,
                channel: params.channel,
                status: 'ACTIVE' as const,
                holdToken: redactedTokenRef,
                tokenHash,
                extensionCount: 0,
                createdAt: dbNow,
                expiresAt,
                maxExpiresAt,
              })),
            )
            .returning();

          const updatedSeats = await tx
            .update(showtimeSeats)
            .set({
              status: 'HELD',
              version: sql`${showtimeSeats.version} + 1`,
            })
            .where(
              and(
                eq(showtimeSeats.showtimeId, params.showtimeId),
                inArray(showtimeSeats.seatId, sortedSeatIds),
              ),
            )
            .returning();

          const [bumpedShowtime] = await tx
            .update(showtimes)
            .set({
              inventoryVersion: sql`${showtimes.inventoryVersion} + 1`,
            })
            .where(eq(showtimes.id, params.showtimeId))
            .returning({ inventoryVersion: showtimes.inventoryVersion });

          const eventVersion = bumpedShowtime?.inventoryVersion ?? 1;
          const updatedBySeatId = new Map(updatedSeats.map((s) => [s.seatId, s]));

          let totalCents = 0;
          let currency = 'USD';

          const holdItems = insertedHolds.map((hold) => {
            const inv = updatedBySeatId.get(hold.seatId)!;
            currency = inv.currency;
            totalCents += Math.round(Number(inv.price) * 100);
            const label =
              inv.seatLabelSnapshot ?? seatMetaMap.get(hold.seatId)?.seatLabel ?? hold.seatId;
            const cat = catMap.get(
              inv.categoryId ?? seatMetaMap.get(hold.seatId)?.categoryId ?? '',
            );

            return {
              id: hold.id,
              holdGroupId: hold.holdGroupId,
              showtimeId: hold.showtimeId,
              seatId: hold.seatId,
              showtimeSeatId: hold.showtimeSeatId,
              seatLabel: label,
              categoryName: cat?.name ?? 'Standard',
              price: inv.price,
              currency: inv.currency,
              channel: hold.channel as HoldChannelValue,
              status: hold.status as SeatHoldStatusValue,
              extensionCount: hold.extensionCount,
              expiresAt: hold.expiresAt.toISOString(),
              maxExpiresAt: hold.maxExpiresAt ? hold.maxExpiresAt.toISOString() : null,
              releasedAt: null,
              consumedAt: null,
              createdAt: hold.createdAt.toISOString(),
            };
          });

          return {
            statusCode: 201,
            result: {
              holdGroupId,
              showtimeId: params.showtimeId,
              branchId: showtimeRow.branchId,
              channel: params.channel,
              status: 'ACTIVE',
              holdToken: rawHoldToken,
              expiresAt: expiresAt.toISOString(),
              maxExpiresAt: maxExpiresAt.toISOString(),
              extensionCount: 0,
              inventoryVersion: eventVersion,
              seats: holdItems,
              totalAmount: (totalCents / 100).toFixed(2),
              currency,
            },
          };
        },
      });

      if (idem.replayed) {
        return {
          result: idem.result,
          replayed: true,
          events: [],
        };
      }

      return {
        result: idem.result,
        replayed: false,
        events: [
          {
            eventType: 'seat.held',
            showtimeId: params.showtimeId,
            eventVersion: idem.result.inventoryVersion,
            seats: idem.result.seats.map((s) => ({
              seatId: s.seatId,
              seatLabel: s.seatLabel,
              state: 'HELD',
              expiresAt: s.expiresAt,
              seatVersion: 1,
            })),
          },
        ],
        auditAction: {
          action: 'SEAT_HOLD_CREATED',
          resourceType: 'seat_hold_group',
          resourceId: idem.result.holdGroupId,
          branchId: idem.result.branchId,
          afterState: {
            showtimeId: params.showtimeId,
            channel: params.channel,
            seatIds: sortedSeatIds,
            expiresAt: idem.result.expiresAt,
          },
        },
      };
    });
  }

  async atomicReleaseHolds(params: {
    holdOrGroupId: string;
    actorUserId: string;
    expectedChannel?: HoldChannelValue;
    allowBranchStaffOverride?: boolean;
    allowedBranchIds?: string[];
    isSuperAdmin?: boolean;
    idempotencyKey?: string;
  }): Promise<
    LockMutationOutcome<{
      releasedHoldIds: string[];
      showtimeId: string;
      status: SeatHoldStatusValue;
      inventoryVersion: number;
    }>
  > {
    return this.runWithRetry(async (tx) => {
      const dbNow = await this.getDbNow(tx);

      const idem = await this.idempotencyService.runWithinTransaction<{
        releasedHoldIds: string[];
        showtimeId: string;
        status: SeatHoldStatusValue;
        inventoryVersion: number;
        releasedSeatDetails?: PostCommitSeatChange[];
      }>(tx, {
        actorUserId: params.actorUserId,
        operation: 'RELEASE_HOLD',
        idempotencyKey: params.idempotencyKey,
        payload: {
          holdOrGroupId: params.holdOrGroupId,
          expectedChannel: params.expectedChannel ?? null,
        },
        dbNow,
        execute: async () => {
          const matchedHolds = await tx
            .select()
            .from(seatHolds)
            .where(
              sql`(${seatHolds.id} = ${params.holdOrGroupId} OR ${seatHolds.holdGroupId} = ${params.holdOrGroupId})`,
            )
            .orderBy(asc(seatHolds.seatId))
            .for('update');

          if (matchedHolds.length === 0) {
            throw new NotFoundException({
              error: InventoryErrorCode.HoldNotFound,
              message: 'Seat hold record not found.',
            });
          }

          const first = matchedHolds[0]!;
          if (params.expectedChannel && first.channel !== params.expectedChannel) {
            throw new ForbiddenException({
              error: InventoryErrorCode.HoldNotOwned,
              message: 'Hold channel does not match portal authorization.',
            });
          }

          if (!params.isSuperAdmin) {
            const ownerMatches = matchedHolds.every((h) => h.actorUserId === params.actorUserId);
            const branchStaffAllowed =
              params.allowBranchStaffOverride &&
              first.channel === 'POS' &&
              first.branchId !== null &&
              (params.allowedBranchIds ?? []).includes(first.branchId);

            if (!ownerMatches && !branchStaffAllowed) {
              throw new ForbiddenException({
                error: InventoryErrorCode.HoldNotOwned,
                message: 'You are not authorized to release this seat hold.',
              });
            }
          }

          const activeTargets = matchedHolds.filter((h) => h.releasedAt === null);
          const showtimeId = first.showtimeId;

          if (activeTargets.length === 0) {
            const [st] = await tx
              .select({ inventoryVersion: showtimes.inventoryVersion })
              .from(showtimes)
              .where(eq(showtimes.id, showtimeId))
              .limit(1);
            return {
              statusCode: 200,
              result: {
                releasedHoldIds: [],
                showtimeId,
                status: first.status as SeatHoldStatusValue,
                inventoryVersion: st?.inventoryVersion ?? 0,
              },
            };
          }

          const targetSeatIds = Array.from(new Set(activeTargets.map((h) => h.seatId))).sort();
          const lockedSeats = await tx
            .select()
            .from(showtimeSeats)
            .where(
              and(
                eq(showtimeSeats.showtimeId, showtimeId),
                inArray(showtimeSeats.seatId, targetSeatIds),
              ),
            )
            .orderBy(asc(showtimeSeats.seatId))
            .for('update');

          const targetHoldIds = activeTargets.map((h) => h.id);
          await tx
            .update(seatHolds)
            .set({
              status: 'RELEASED',
              releasedAt: dbNow,
            })
            .where(inArray(seatHolds.id, targetHoldIds));

          const releasableSeatIds = lockedSeats
            .filter((s) => this.stateMachine.normalizeState(s.status) === 'HELD')
            .map((s) => s.seatId);

          let updatedSeats: Array<typeof showtimeSeats.$inferSelect> = [];
          if (releasableSeatIds.length > 0) {
            updatedSeats = await tx
              .update(showtimeSeats)
              .set({
                status: 'AVAILABLE',
                version: sql`${showtimeSeats.version} + 1`,
              })
              .where(
                and(
                  eq(showtimeSeats.showtimeId, showtimeId),
                  inArray(showtimeSeats.seatId, releasableSeatIds),
                ),
              )
              .returning();
          }

          const [bumped] = await tx
            .update(showtimes)
            .set({ inventoryVersion: sql`${showtimes.inventoryVersion} + 1` })
            .where(eq(showtimes.id, showtimeId))
            .returning({ inventoryVersion: showtimes.inventoryVersion });

          const eventVersion = bumped?.inventoryVersion ?? 1;

          return {
            statusCode: 200,
            result: {
              releasedHoldIds: targetHoldIds,
              showtimeId,
              status: 'RELEASED',
              inventoryVersion: eventVersion,
              releasedSeatDetails: updatedSeats.map((s) => ({
                seatId: s.seatId,
                seatLabel: s.seatLabelSnapshot ?? s.seatId,
                state: 'AVAILABLE' as const,
                expiresAt: null,
                seatVersion: s.version,
              })),
            },
          };
        },
      });

      const { releasedSeatDetails, ...publicResult } = idem.result;
      return {
        result: publicResult,
        replayed: idem.replayed,
        events:
          !idem.replayed && releasedSeatDetails && releasedSeatDetails.length > 0
            ? [
                {
                  eventType: 'seat.released',
                  showtimeId: publicResult.showtimeId,
                  eventVersion: publicResult.inventoryVersion,
                  seats: releasedSeatDetails,
                },
              ]
            : [],
        auditAction:
          !idem.replayed && publicResult.releasedHoldIds.length > 0
            ? {
                action: 'SEAT_HOLD_RELEASED',
                resourceType: 'seat_hold',
                resourceId: params.holdOrGroupId,
                afterState: {
                  showtimeId: publicResult.showtimeId,
                  releasedHoldIds: publicResult.releasedHoldIds,
                },
              }
            : undefined,
      };
    });
  }

  async atomicExtendHold(params: {
    holdOrGroupId: string;
    actorUserId: string;
    idempotencyKey?: string;
  }): Promise<LockMutationOutcome<SeatHoldGroupDto>> {
    return this.runWithRetry(async (tx) => {
      const dbNow = await this.getDbNow(tx);

      const idem = await this.idempotencyService.runWithinTransaction<SeatHoldGroupDto>(tx, {
        actorUserId: params.actorUserId,
        operation: 'EXTEND_HOLD',
        idempotencyKey: params.idempotencyKey,
        payload: { holdOrGroupId: params.holdOrGroupId },
        dbNow,
        execute: async () => {
          const holds = await tx
            .select()
            .from(seatHolds)
            .where(
              sql`(${seatHolds.id} = ${params.holdOrGroupId} OR ${seatHolds.holdGroupId} = ${params.holdOrGroupId})`,
            )
            .orderBy(asc(seatHolds.seatId))
            .for('update');

          if (holds.length === 0) {
            throw new NotFoundException({
              error: InventoryErrorCode.HoldNotFound,
              message: 'Seat hold not found.',
            });
          }

          if (!holds.every((h) => h.actorUserId === params.actorUserId)) {
            throw new ForbiddenException({
              error: InventoryErrorCode.HoldNotOwned,
              message: 'You cannot extend another customer hold.',
            });
          }

          const first = holds[0]!;
          if (holds.some((h) => h.releasedAt !== null || h.status !== 'ACTIVE')) {
            throw new ConflictException({
              error: InventoryErrorCode.HoldExpired,
              message: 'Hold is no longer active and cannot be extended.',
            });
          }

          if (first.expiresAt.getTime() <= dbNow.getTime()) {
            throw new ConflictException({
              error: InventoryErrorCode.HoldExpired,
              message: 'Hold has already expired.',
            });
          }

          const [showtimeRow] = await tx
            .select()
            .from(showtimes)
            .where(eq(showtimes.id, first.showtimeId))
            .limit(1);
          if (!showtimeRow) {
            throw new NotFoundException({
              error: InventoryErrorCode.ShowtimeNotAvailable,
              message: 'Showtime not found.',
            });
          }

          const cfg = await this.readHoldConfiguration(tx, showtimeRow.branchId);
          if (first.extensionCount >= cfg.maxHoldExtensions) {
            throw new ConflictException({
              error: InventoryErrorCode.HoldExtensionLimitReached,
              message: `Maximum hold extensions (${cfg.maxHoldExtensions}) reached.`,
            });
          }

          const ceiling =
            first.maxExpiresAt ??
            new Date(first.createdAt.getTime() + cfg.defaultHoldDurationSeconds * 2 * 1000);
          const candidateExpiry = new Date(
            Math.max(first.expiresAt.getTime(), dbNow.getTime()) + cfg.holdExtensionSeconds * 1000,
          );
          const nextExpiry = new Date(Math.min(candidateExpiry.getTime(), ceiling.getTime()));

          if (nextExpiry.getTime() <= first.expiresAt.getTime()) {
            throw new ConflictException({
              error: InventoryErrorCode.HoldExtensionLimitReached,
              message: 'Hold has reached its maximum allowed lifetime ceiling.',
            });
          }

          const holdIds = holds.map((h) => h.id);
          const updatedHolds = await tx
            .update(seatHolds)
            .set({
              expiresAt: nextExpiry,
              extensionCount: sql`${seatHolds.extensionCount} + 1`,
            })
            .where(inArray(seatHolds.id, holdIds))
            .returning();

          const seatIds = Array.from(new Set(holds.map((h) => h.seatId))).sort();
          const [invSeats, catRows, bumpedShowtime] = await Promise.all([
            tx
              .select()
              .from(showtimeSeats)
              .where(
                and(
                  eq(showtimeSeats.showtimeId, first.showtimeId),
                  inArray(showtimeSeats.seatId, seatIds),
                ),
              ),
            tx.select().from(seatCategories),
            tx
              .update(showtimes)
              .set({ inventoryVersion: sql`${showtimes.inventoryVersion} + 1` })
              .where(eq(showtimes.id, first.showtimeId))
              .returning({ inventoryVersion: showtimes.inventoryVersion }),
          ]);

          const invBySeatId = new Map(invSeats.map((s) => [s.seatId, s]));
          const catById = new Map(catRows.map((c) => [c.id, c]));
          let totalCents = 0;
          let currency = 'USD';

          const mappedSeats = updatedHolds.map((h) => {
            const inv = invBySeatId.get(h.seatId)!;
            currency = inv.currency;
            totalCents += Math.round(Number(inv.price) * 100);
            const cat = inv.categoryId ? catById.get(inv.categoryId) : undefined;
            return {
              id: h.id,
              holdGroupId: h.holdGroupId,
              showtimeId: h.showtimeId,
              seatId: h.seatId,
              showtimeSeatId: h.showtimeSeatId,
              seatLabel: inv.seatLabelSnapshot ?? h.seatId,
              categoryName: cat?.name ?? 'Standard',
              price: inv.price,
              currency: inv.currency,
              channel: h.channel as HoldChannelValue,
              status: h.status as SeatHoldStatusValue,
              extensionCount: h.extensionCount,
              expiresAt: h.expiresAt.toISOString(),
              maxExpiresAt: h.maxExpiresAt ? h.maxExpiresAt.toISOString() : null,
              releasedAt: null,
              consumedAt: null,
              createdAt: h.createdAt.toISOString(),
            };
          });

          return {
            statusCode: 200,
            result: {
              holdGroupId: first.holdGroupId,
              showtimeId: first.showtimeId,
              branchId: first.branchId,
              channel: first.channel as HoldChannelValue,
              status: 'ACTIVE',
              expiresAt: nextExpiry.toISOString(),
              maxExpiresAt: ceiling.toISOString(),
              extensionCount: first.extensionCount + 1,
              inventoryVersion: bumpedShowtime[0]?.inventoryVersion ?? 1,
              seats: mappedSeats,
              totalAmount: (totalCents / 100).toFixed(2),
              currency,
            },
          };
        },
      });

      return {
        result: idem.result,
        replayed: idem.replayed,
        events: !idem.replayed
          ? [
              {
                eventType: 'seat.held',
                showtimeId: idem.result.showtimeId,
                eventVersion: idem.result.inventoryVersion,
                seats: idem.result.seats.map((s) => ({
                  seatId: s.seatId,
                  seatLabel: s.seatLabel,
                  state: 'HELD',
                  expiresAt: s.expiresAt,
                  seatVersion: 1,
                })),
              },
            ]
          : [],
        auditAction: !idem.replayed
          ? {
              action: 'SEAT_HOLD_EXTENDED',
              resourceType: 'seat_hold_group',
              resourceId: idem.result.holdGroupId,
              branchId: idem.result.branchId,
              afterState: {
                expiresAt: idem.result.expiresAt,
                extensionCount: idem.result.extensionCount,
              },
            }
          : undefined,
      };
    });
  }

  async atomicBlockSeats(params: {
    showtimeId: string;
    seatIds: string[];
    actorUserId: string;
    reason: string;
    targetState: 'BLOCKED' | 'UNAVAILABLE';
    overrideActiveHold: boolean;
  }): Promise<LockMutationOutcome<SeatBlockResultDto>> {
    const sortedSeatIds = Array.from(new Set(params.seatIds)).sort();
    return this.runWithRetry(async (tx) => {
      const dbNow = await this.getDbNow(tx);

      const [showtimeRow] = await tx
        .select()
        .from(showtimes)
        .where(eq(showtimes.id, params.showtimeId))
        .limit(1);
      if (!showtimeRow) {
        throw new NotFoundException({
          error: InventoryErrorCode.ShowtimeNotAvailable,
          message: 'Showtime not found.',
        });
      }

      const [anyExistingSeat] = await tx
        .select({ id: showtimeSeats.id })
        .from(showtimeSeats)
        .where(eq(showtimeSeats.showtimeId, params.showtimeId))
        .limit(1);
      if (!anyExistingSeat) {
        await this.initializationService.initializeWithinExecutor(tx, params.showtimeId);
      }

      const lockedSeats = await tx
        .select()
        .from(showtimeSeats)
        .where(
          and(
            eq(showtimeSeats.showtimeId, params.showtimeId),
            inArray(showtimeSeats.seatId, sortedSeatIds),
          ),
        )
        .orderBy(asc(showtimeSeats.seatId))
        .for('update');

      if (lockedSeats.length !== sortedSeatIds.length) {
        throw new BadRequestException({
          error: InventoryErrorCode.InvalidSeatSelection,
          message: 'One or more seats do not belong to this showtime inventory.',
        });
      }

      const openHolds = await tx
        .select()
        .from(seatHolds)
        .where(
          and(
            eq(seatHolds.showtimeId, params.showtimeId),
            inArray(seatHolds.seatId, sortedSeatIds),
            isNull(seatHolds.releasedAt),
          ),
        )
        .orderBy(asc(seatHolds.seatId))
        .for('update');

      const holdBySeatId = new Map(openHolds.map((h) => [h.seatId, h]));
      const releasedHoldIds: string[] = [];

      for (const inv of lockedSeats) {
        const label = inv.seatLabelSnapshot ?? inv.seatId;
        const currentState = this.stateMachine.normalizeState(inv.status);
        if (currentState === 'SOLD') {
          throw new ConflictException({
            error: InventoryErrorCode.SeatAlreadySold,
            message: `Seat ${label} is already sold and cannot be blocked.`,
          });
        }

        const openHold = holdBySeatId.get(inv.seatId);
        if (openHold && openHold.expiresAt.getTime() > dbNow.getTime()) {
          if (!params.overrideActiveHold) {
            throw new ConflictException({
              error: InventoryErrorCode.SeatAlreadyHeld,
              message: `Seat ${label} has an active hold. Pass overrideActiveHold=true with reason to override.`,
            });
          }
          releasedHoldIds.push(openHold.id);
        } else if (openHold) {
          releasedHoldIds.push(openHold.id);
        }
      }

      if (releasedHoldIds.length > 0) {
        await tx
          .update(seatHolds)
          .set({
            status: 'RELEASED',
            releasedAt: dbNow,
          })
          .where(inArray(seatHolds.id, releasedHoldIds));
      }

      const updatedSeats = await tx
        .update(showtimeSeats)
        .set({
          status: params.targetState,
          blockReason: params.reason.trim(),
          blockedByUserId: params.actorUserId,
          blockedAt: dbNow,
          version: sql`${showtimeSeats.version} + 1`,
        })
        .where(
          and(
            eq(showtimeSeats.showtimeId, params.showtimeId),
            inArray(showtimeSeats.seatId, sortedSeatIds),
          ),
        )
        .returning();

      const [bumped] = await tx
        .update(showtimes)
        .set({ inventoryVersion: sql`${showtimes.inventoryVersion} + 1` })
        .where(eq(showtimes.id, params.showtimeId))
        .returning({ inventoryVersion: showtimes.inventoryVersion });

      const eventVersion = bumped?.inventoryVersion ?? 1;

      return {
        result: {
          showtimeId: params.showtimeId,
          updatedSeatIds: sortedSeatIds,
          releasedHoldIds,
          state: params.targetState,
          inventoryVersion: eventVersion,
        },
        replayed: false,
        events: [
          {
            eventType: 'seat.blocked',
            showtimeId: params.showtimeId,
            eventVersion,
            seats: updatedSeats.map((s) => ({
              seatId: s.seatId,
              seatLabel: s.seatLabelSnapshot ?? s.seatId,
              state: params.targetState,
              expiresAt: null,
              seatVersion: s.version,
            })),
          },
        ],
        auditAction: {
          action: params.overrideActiveHold ? 'SEAT_BLOCKED_WITH_HOLD_OVERRIDE' : 'SEAT_BLOCKED',
          resourceType: 'showtime',
          resourceId: params.showtimeId,
          branchId: showtimeRow.branchId,
          afterState: {
            seatIds: sortedSeatIds,
            targetState: params.targetState,
            reason: params.reason,
            releasedHoldIds,
          },
        },
      };
    });
  }

  async atomicUnblockSeats(params: {
    showtimeId: string;
    seatIds: string[];
    actorUserId: string;
    reason?: string;
  }): Promise<LockMutationOutcome<SeatBlockResultDto>> {
    const sortedSeatIds = Array.from(new Set(params.seatIds)).sort();
    return this.runWithRetry(async (tx) => {
      const [showtimeRow] = await tx
        .select()
        .from(showtimes)
        .where(eq(showtimes.id, params.showtimeId))
        .limit(1);
      if (!showtimeRow) {
        throw new NotFoundException({
          error: InventoryErrorCode.ShowtimeNotAvailable,
          message: 'Showtime not found.',
        });
      }

      const lockedSeats = await tx
        .select()
        .from(showtimeSeats)
        .where(
          and(
            eq(showtimeSeats.showtimeId, params.showtimeId),
            inArray(showtimeSeats.seatId, sortedSeatIds),
          ),
        )
        .orderBy(asc(showtimeSeats.seatId))
        .for('update');

      if (lockedSeats.length !== sortedSeatIds.length) {
        throw new BadRequestException({
          error: InventoryErrorCode.InvalidSeatSelection,
          message: 'One or more seats do not belong to this showtime inventory.',
        });
      }

      for (const inv of lockedSeats) {
        const label = inv.seatLabelSnapshot ?? inv.seatId;
        const normalized = this.stateMachine.normalizeState(inv.status);
        if (
          normalized !== 'BLOCKED' &&
          normalized !== 'UNAVAILABLE' &&
          normalized !== 'AVAILABLE'
        ) {
          this.stateMachine.assertCanTransition(normalized, 'AVAILABLE', label);
        }
      }

      const updatedSeats = await tx
        .update(showtimeSeats)
        .set({
          status: 'AVAILABLE',
          blockReason: null,
          blockedByUserId: null,
          blockedAt: null,
          version: sql`${showtimeSeats.version} + 1`,
        })
        .where(
          and(
            eq(showtimeSeats.showtimeId, params.showtimeId),
            inArray(showtimeSeats.seatId, sortedSeatIds),
          ),
        )
        .returning();

      const [bumped] = await tx
        .update(showtimes)
        .set({ inventoryVersion: sql`${showtimes.inventoryVersion} + 1` })
        .where(eq(showtimes.id, params.showtimeId))
        .returning({ inventoryVersion: showtimes.inventoryVersion });

      const eventVersion = bumped?.inventoryVersion ?? 1;

      return {
        result: {
          showtimeId: params.showtimeId,
          updatedSeatIds: sortedSeatIds,
          releasedHoldIds: [],
          state: 'AVAILABLE' as CanonicalSeatStateValue,
          inventoryVersion: eventVersion,
        },
        replayed: false,
        events: [
          {
            eventType: 'seat.released',
            showtimeId: params.showtimeId,
            eventVersion,
            seats: updatedSeats.map((s) => ({
              seatId: s.seatId,
              seatLabel: s.seatLabelSnapshot ?? s.seatId,
              state: 'AVAILABLE',
              expiresAt: null,
              seatVersion: s.version,
            })),
          },
        ],
        auditAction: {
          action: 'SEAT_UNBLOCKED',
          resourceType: 'showtime',
          resourceId: params.showtimeId,
          branchId: showtimeRow.branchId,
          afterState: {
            seatIds: sortedSeatIds,
            reason: params.reason ?? 'Restored to available pool',
          },
        },
      };
    });
  }

  /**
   * Phase 8 Booking/Payment settlement hook: atomically transitions an active unexpired
   * hold group from HELD -> SOLD and marks holds CONSUMED within the caller's or dedicated lock.
   */
  async consumeHoldGroupForSale(params: {
    holdGroupId: string;
    actorUserId: string;
    bookingId: string;
  }): Promise<LockMutationOutcome<{ soldSeatIds: string[]; inventoryVersion: number }>> {
    return this.runWithRetry(async (tx) => {
      const dbNow = await this.getDbNow(tx);

      const holds = await tx
        .select()
        .from(seatHolds)
        .where(eq(seatHolds.holdGroupId, params.holdGroupId))
        .orderBy(asc(seatHolds.seatId))
        .for('update');

      if (holds.length === 0) {
        throw new NotFoundException({
          error: InventoryErrorCode.HoldNotFound,
          message: 'Seat hold group not found.',
        });
      }

      if (!holds.every((h) => h.actorUserId === params.actorUserId)) {
        throw new ForbiddenException({
          error: InventoryErrorCode.HoldNotOwned,
          message: 'Cannot consume another actor seat hold.',
        });
      }

      if (
        holds.some((h) => h.releasedAt !== null || h.status !== 'ACTIVE' || h.expiresAt <= dbNow)
      ) {
        throw new ConflictException({
          error: InventoryErrorCode.HoldExpired,
          message: 'Seat hold is expired or already released.',
        });
      }

      const showtimeId = holds[0]!.showtimeId;
      const seatIds = holds.map((h) => h.seatId).sort();

      const lockedSeats = await tx
        .select()
        .from(showtimeSeats)
        .where(
          and(eq(showtimeSeats.showtimeId, showtimeId), inArray(showtimeSeats.seatId, seatIds)),
        )
        .orderBy(asc(showtimeSeats.seatId))
        .for('update');

      for (const inv of lockedSeats) {
        this.stateMachine.assertCanTransition(
          inv.status,
          'SOLD',
          inv.seatLabelSnapshot ?? inv.seatId,
        );
      }

      await tx
        .update(seatHolds)
        .set({
          status: 'CONSUMED',
          consumedAt: dbNow,
          releasedAt: dbNow,
          bookingId: params.bookingId,
        })
        .where(eq(seatHolds.holdGroupId, params.holdGroupId));

      const updatedSeats = await tx
        .update(showtimeSeats)
        .set({
          status: 'SOLD',
          bookingId: params.bookingId,
          version: sql`${showtimeSeats.version} + 1`,
        })
        .where(
          and(eq(showtimeSeats.showtimeId, showtimeId), inArray(showtimeSeats.seatId, seatIds)),
        )
        .returning();

      const [bumped] = await tx
        .update(showtimes)
        .set({ inventoryVersion: sql`${showtimes.inventoryVersion} + 1` })
        .where(eq(showtimes.id, showtimeId))
        .returning({ inventoryVersion: showtimes.inventoryVersion });

      const eventVersion = bumped?.inventoryVersion ?? 1;

      return {
        result: {
          soldSeatIds: seatIds,
          inventoryVersion: eventVersion,
        },
        replayed: false,
        events: [
          {
            eventType: 'seat.sold',
            showtimeId,
            eventVersion,
            seats: updatedSeats.map((s) => ({
              seatId: s.seatId,
              seatLabel: s.seatLabelSnapshot ?? s.seatId,
              state: 'SOLD',
              expiresAt: null,
              seatVersion: s.version,
            })),
          },
        ],
      };
    });
  }
}
