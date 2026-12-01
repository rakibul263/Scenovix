import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import {
  and,
  asc,
  branchEmployees,
  desc,
  eq,
  gt,
  inArray,
  isNull,
  seatCategories,
  seatHolds,
  showtimes,
  showtimeSeats,
  sql,
} from '@scenovix/database';
import {
  type HoldChannelValue,
  InventoryErrorCode,
  type SeatBlockResultDto,
  type SeatHoldGroupDto,
  type SeatHoldStatusValue,
} from '@scenovix/shared';

import type { AuthenticatedUserContext } from '../../common/interfaces/request-context.interface';
import { DatabaseService } from '../../database/database.service';
import { BranchAccessService } from '../branch-access/branch-access.service';
import { InventoryAuditService } from './inventory-audit.service';
import { SeatLockingService } from './seat-locking.service';

interface RequestMeta {
  ipAddress?: string;
  userAgent?: string;
}

@Injectable()
export class SeatHoldService {
  constructor(
    private readonly databaseService: DatabaseService,
    private readonly seatLockingService: SeatLockingService,
    private readonly branchAccessService: BranchAccessService,
    private readonly inventoryAuditService: InventoryAuditService,
  ) {}

  async createCustomerHold(
    showtimeId: string,
    seatIds: string[],
    actor: AuthenticatedUserContext,
    idempotencyKey?: string,
    meta?: RequestMeta,
  ): Promise<SeatHoldGroupDto> {
    const outcome = await this.seatLockingService.atomicCreateHoldGroup({
      showtimeId,
      seatIds,
      actorUserId: actor.id,
      channel: 'ONLINE',
      idempotencyKey,
      allowedShowtimeStatuses: ['PUBLISHED', 'ACTIVE'],
    });

    if (outcome.auditAction && !outcome.replayed) {
      await this.inventoryAuditService.record({
        actorUserId: actor.id,
        ...outcome.auditAction,
        ipAddress: meta?.ipAddress,
        userAgent: meta?.userAgent,
      });
    }

    return outcome.result;
  }

  async createPosHold(
    showtimeId: string,
    seatIds: string[],
    actor: AuthenticatedUserContext,
    idempotencyKey?: string,
    meta?: RequestMeta,
  ): Promise<SeatHoldGroupDto> {
    await this.assertEmployeeShowtimeBranchAccess(showtimeId, actor.id);

    const outcome = await this.seatLockingService.atomicCreateHoldGroup({
      showtimeId,
      seatIds,
      actorUserId: actor.id,
      channel: 'POS',
      idempotencyKey,
      allowedShowtimeStatuses: ['SCHEDULED', 'PUBLISHED', 'ACTIVE'],
    });

    if (outcome.auditAction && !outcome.replayed) {
      await this.inventoryAuditService.record({
        actorUserId: actor.id,
        ...outcome.auditAction,
        ipAddress: meta?.ipAddress,
        userAgent: meta?.userAgent,
      });
    }

    return outcome.result;
  }

  async getHoldById(
    holdOrGroupId: string,
    actor: AuthenticatedUserContext,
    expectedChannel: HoldChannelValue,
    isSuperAdmin = false,
  ): Promise<SeatHoldGroupDto> {
    const db = this.databaseService.getClient();
    const holds = await db
      .select()
      .from(seatHolds)
      .where(
        sql`(${seatHolds.id} = ${holdOrGroupId} OR ${seatHolds.holdGroupId} = ${holdOrGroupId})`,
      )
      .orderBy(asc(seatHolds.seatId));

    if (holds.length === 0) {
      throw new NotFoundException({
        error: InventoryErrorCode.HoldNotFound,
        message: 'Seat hold not found.',
      });
    }

    const first = holds[0]!;
    if (first.channel !== expectedChannel && !isSuperAdmin) {
      throw new ForbiddenException({
        error: InventoryErrorCode.HoldNotOwned,
        message: 'Hold channel does not match portal authorization.',
      });
    }

    if (expectedChannel === 'ONLINE') {
      if (!holds.every((h) => h.actorUserId === actor.id)) {
        throw new ForbiddenException({
          error: InventoryErrorCode.HoldNotOwned,
          message: 'You are not authorized to view this seat hold.',
        });
      }
    } else if (!isSuperAdmin && first.branchId) {
      const allowed = await this.branchAccessService.verifyUserBranchAccess(
        actor.id,
        first.branchId,
      );
      if (!allowed) {
        throw new ForbiddenException({
          error: InventoryErrorCode.BranchAccessDenied,
          message: 'You do not have access to this branch seat hold.',
        });
      }
    }

    const dbNowRes = await db.execute<{ db_now: string | Date }>(sql`SELECT NOW() AS db_now`);
    const dbNow = dbNowRes.rows?.[0]?.db_now ? new Date(dbNowRes.rows[0].db_now) : new Date();

    return this.hydrateHoldGroupDto(holds, dbNow);
  }

  async getActiveHoldForCustomerShowtime(
    showtimeId: string,
    actor: AuthenticatedUserContext,
  ): Promise<SeatHoldGroupDto | null> {
    const db = this.databaseService.getClient();
    const dbNowRes = await db.execute<{ db_now: string | Date }>(sql`SELECT NOW() AS db_now`);
    const dbNow = dbNowRes.rows?.[0]?.db_now ? new Date(dbNowRes.rows[0].db_now) : new Date();

    const activeRows = await db
      .select()
      .from(seatHolds)
      .where(
        and(
          eq(seatHolds.showtimeId, showtimeId),
          eq(seatHolds.actorUserId, actor.id),
          eq(seatHolds.channel, 'ONLINE'),
          eq(seatHolds.status, 'ACTIVE'),
          isNull(seatHolds.releasedAt),
          gt(seatHolds.expiresAt, dbNow),
        ),
      )
      .orderBy(desc(seatHolds.createdAt), asc(seatHolds.seatId));

    if (activeRows.length === 0) {
      return null;
    }

    const latestGroupId = activeRows[0]!.holdGroupId;
    const groupHolds = activeRows.filter((row) => row.holdGroupId === latestGroupId);
    return this.hydrateHoldGroupDto(groupHolds, dbNow);
  }

  private async hydrateHoldGroupDto(
    holds: Array<typeof seatHolds.$inferSelect>,
    dbNow: Date,
  ): Promise<SeatHoldGroupDto> {
    const db = this.databaseService.getClient();
    const first = holds[0]!;

    const seatIds = holds.map((h) => h.seatId);
    const [invRows, catRows, [showtimeRow]] = await Promise.all([
      db
        .select()
        .from(showtimeSeats)
        .where(
          and(
            eq(showtimeSeats.showtimeId, first.showtimeId),
            inArray(showtimeSeats.seatId, seatIds),
          ),
        ),
      db.select().from(seatCategories),
      db
        .select({ inventoryVersion: showtimes.inventoryVersion })
        .from(showtimes)
        .where(eq(showtimes.id, first.showtimeId))
        .limit(1),
    ]);

    const invMap = new Map(invRows.map((i) => [i.seatId, i]));
    const catMap = new Map(catRows.map((c) => [c.id, c]));

    let totalCents = 0;
    let currency = 'USD';

    const items = holds.map((h) => {
      const inv = invMap.get(h.seatId);
      const price = inv?.price ?? '0.00';
      currency = inv?.currency ?? currency;
      totalCents += Math.round(Number(price) * 100);
      const cat = inv?.categoryId ? catMap.get(inv.categoryId) : undefined;
      const effectiveStatus: SeatHoldStatusValue =
        h.status === 'ACTIVE' && h.expiresAt <= dbNow
          ? 'EXPIRED'
          : (h.status as SeatHoldStatusValue);

      return {
        id: h.id,
        holdGroupId: h.holdGroupId,
        showtimeId: h.showtimeId,
        seatId: h.seatId,
        showtimeSeatId: h.showtimeSeatId,
        seatLabel: inv?.seatLabelSnapshot ?? h.seatId,
        categoryName: cat?.name ?? 'Standard',
        price,
        currency,
        channel: h.channel as HoldChannelValue,
        status: effectiveStatus,
        extensionCount: h.extensionCount,
        expiresAt: h.expiresAt.toISOString(),
        maxExpiresAt: h.maxExpiresAt ? h.maxExpiresAt.toISOString() : null,
        releasedAt: h.releasedAt ? h.releasedAt.toISOString() : null,
        consumedAt: h.consumedAt ? h.consumedAt.toISOString() : null,
        createdAt: h.createdAt.toISOString(),
      };
    });

    const overallStatus = items[0]?.status ?? (first.status as SeatHoldStatusValue);

    return {
      holdGroupId: first.holdGroupId,
      showtimeId: first.showtimeId,
      branchId: first.branchId,
      channel: first.channel as HoldChannelValue,
      status: overallStatus,
      expiresAt: first.expiresAt.toISOString(),
      maxExpiresAt: first.maxExpiresAt ? first.maxExpiresAt.toISOString() : null,
      extensionCount: first.extensionCount,
      inventoryVersion: showtimeRow?.inventoryVersion ?? 0,
      seats: items,
      totalAmount: (totalCents / 100).toFixed(2),
      currency,
    };
  }

  async releaseHold(
    holdOrGroupId: string,
    actor: AuthenticatedUserContext,
    expectedChannel: HoldChannelValue,
    isSuperAdmin = false,
    idempotencyKey?: string,
    meta?: RequestMeta,
  ) {
    let allowedBranchIds: string[] = [];
    if (expectedChannel === 'POS' && !isSuperAdmin) {
      const db = this.databaseService.getClient();
      const rows = await db
        .select({ branchId: branchEmployees.branchId })
        .from(branchEmployees)
        .where(
          and(eq(branchEmployees.userId, actor.id), eq(branchEmployees.employeeStatus, 'ACTIVE')),
        );
      allowedBranchIds = rows.map((r) => r.branchId);
    }

    const outcome = await this.seatLockingService.atomicReleaseHolds({
      holdOrGroupId,
      actorUserId: actor.id,
      expectedChannel,
      allowBranchStaffOverride: expectedChannel === 'POS',
      allowedBranchIds,
      isSuperAdmin,
      idempotencyKey,
    });

    if (outcome.auditAction && !outcome.replayed) {
      await this.inventoryAuditService.record({
        actorUserId: actor.id,
        ...outcome.auditAction,
        ipAddress: meta?.ipAddress,
        userAgent: meta?.userAgent,
      });
    }

    return outcome.result;
  }

  async releaseAllUserHoldsForShowtime(
    showtimeId: string,
    actor: AuthenticatedUserContext,
    channel: HoldChannelValue,
    meta?: RequestMeta,
  ): Promise<{ releasedGroupIds: string[]; releasedHoldCount: number }> {
    const db = this.databaseService.getClient();
    const activeHolds = await db
      .select({ holdGroupId: seatHolds.holdGroupId })
      .from(seatHolds)
      .where(
        and(
          eq(seatHolds.showtimeId, showtimeId),
          eq(seatHolds.actorUserId, actor.id),
          eq(seatHolds.channel, channel),
          isNull(seatHolds.releasedAt),
        ),
      );

    const groupIds = Array.from(new Set(activeHolds.map((h) => h.holdGroupId)));
    let releasedHoldCount = 0;

    for (const groupId of groupIds) {
      const res = await this.releaseHold(groupId, actor, channel, false, undefined, meta);
      releasedHoldCount += res.releasedHoldIds.length;
    }

    return {
      releasedGroupIds: groupIds,
      releasedHoldCount,
    };
  }

  async extendCustomerHold(
    holdOrGroupId: string,
    actor: AuthenticatedUserContext,
    idempotencyKey?: string,
    meta?: RequestMeta,
  ): Promise<SeatHoldGroupDto> {
    const outcome = await this.seatLockingService.atomicExtendHold({
      holdOrGroupId,
      actorUserId: actor.id,
      idempotencyKey,
    });

    if (outcome.auditAction && !outcome.replayed) {
      await this.inventoryAuditService.record({
        actorUserId: actor.id,
        ...outcome.auditAction,
        ipAddress: meta?.ipAddress,
        userAgent: meta?.userAgent,
      });
    }

    return outcome.result;
  }

  async blockSeats(
    showtimeId: string,
    input: {
      seatIds: string[];
      reason: string;
      targetState: 'BLOCKED' | 'UNAVAILABLE';
      overrideActiveHold: boolean;
    },
    actor: AuthenticatedUserContext,
    isSuperAdmin: boolean,
    meta?: RequestMeta,
  ): Promise<SeatBlockResultDto> {
    if (!isSuperAdmin) {
      await this.assertEmployeeShowtimeBranchAccess(showtimeId, actor.id);
    }

    const outcome = await this.seatLockingService.atomicBlockSeats({
      showtimeId,
      seatIds: input.seatIds,
      actorUserId: actor.id,
      reason: input.reason,
      targetState: input.targetState,
      overrideActiveHold: input.overrideActiveHold,
    });

    if (outcome.auditAction) {
      await this.inventoryAuditService.record({
        actorUserId: actor.id,
        ...outcome.auditAction,
        ipAddress: meta?.ipAddress,
        userAgent: meta?.userAgent,
      });
    }

    return outcome.result;
  }

  async unblockSeats(
    showtimeId: string,
    input: { seatIds: string[]; reason?: string },
    actor: AuthenticatedUserContext,
    isSuperAdmin: boolean,
    meta?: RequestMeta,
  ): Promise<SeatBlockResultDto> {
    if (!isSuperAdmin) {
      await this.assertEmployeeShowtimeBranchAccess(showtimeId, actor.id);
    }

    const outcome = await this.seatLockingService.atomicUnblockSeats({
      showtimeId,
      seatIds: input.seatIds,
      actorUserId: actor.id,
      reason: input.reason,
    });

    if (outcome.auditAction) {
      await this.inventoryAuditService.record({
        actorUserId: actor.id,
        ...outcome.auditAction,
        ipAddress: meta?.ipAddress,
        userAgent: meta?.userAgent,
      });
    }

    return outcome.result;
  }

  async assertEmployeeShowtimeBranchAccess(showtimeId: string, userId: string): Promise<string> {
    const db = this.databaseService.getClient();
    const [showtimeRow] = await db
      .select({ branchId: showtimes.branchId })
      .from(showtimes)
      .where(eq(showtimes.id, showtimeId))
      .limit(1);

    if (!showtimeRow) {
      throw new NotFoundException({
        error: InventoryErrorCode.ShowtimeNotAvailable,
        message: 'Showtime not found.',
      });
    }

    const allowed = await this.branchAccessService.verifyUserBranchAccess(
      userId,
      showtimeRow.branchId,
    );
    if (!allowed) {
      throw new ForbiddenException({
        error: InventoryErrorCode.BranchAccessDenied,
        message: 'You are not authorized to access seat inventory for this branch.',
      });
    }

    return showtimeRow.branchId;
  }
}
