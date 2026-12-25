import { randomBytes } from 'node:crypto';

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
  bookingDiscounts,
  bookings,
  bookingSeats,
  bookingStatusHistory,
  branches,
  branchSettings,
  cinemas,
  desc,
  discounts,
  eq,
  inArray,
  movieMedia,
  movies,
  payments,
  refunds,
  screens,
  seatHolds,
  showtimes,
  showtimeSeats,
  sql,
  systemSettings,
  userProfiles,
  users,
} from '@scenovix/database';
import {
  type BookingDetailDto,
  BookingErrorCode,
  type BookingPriceBreakdownDto,
  type BookingStatusValue,
  type BookingSummaryDto,
  type CancellationPolicySnapshotDto,
  type PaginatedResponse,
  type PaymentMethodValue,
  type PaymentStatusValue,
} from '@scenovix/shared';

import type { AuthenticatedUserContext } from '../../common/interfaces/request-context.interface';
import { DatabaseService } from '../../database/database.service';
import { AuditService } from '../audit/audit.service';
import { InventoryIdempotencyService } from '../inventory/inventory-idempotency.service';
import type { DbExecutor } from '../inventory/inventory-initialization.service';
import { type PostCommitSeatChange, SeatRealtimeService } from '../inventory/seat-realtime.service';
import { PaymentProviderRegistryService } from '../payment-providers/payment-provider-registry.service';
import { EventOutboxProcessor } from '../realtime/event-outbox.processor';
import { RealtimeRoomBuilder } from '../realtime/realtime.constants';
import { RealtimeEventPublisher } from '../realtime/realtime-event-publisher.service';
import { TicketIssuanceService } from '../tickets/ticket-issuance.service';
import { BookingNotificationService } from './booking-notification.service';
import { BookingPricingService } from './booking-pricing.service';
import { BookingStateMachineService } from './booking-state-machine.service';
import type {
  CreateBookingFromHoldDto,
  ListCustomerBookingsQueryDto,
  QuoteBookingPriceDto,
} from './dto/bookings.dto';

const REF_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

function generateBookingReference(): string {
  const bytes = randomBytes(10);
  let chars = '';
  for (let i = 0; i < 10; i += 1) {
    const idx = bytes[i]! % REF_ALPHABET.length;
    chars += REF_ALPHABET[idx];
  }
  return `SCX-${chars.slice(0, 6)}-${chars.slice(6, 10)}`;
}

function getPgConstraint(error: unknown): { code?: string; constraint?: string } {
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
export class BookingsService {
  constructor(
    private readonly databaseService: DatabaseService,
    private readonly stateMachine: BookingStateMachineService,
    private readonly pricingService: BookingPricingService,
    private readonly notificationService: BookingNotificationService,
    private readonly idempotencyService: InventoryIdempotencyService,
    private readonly seatRealtimeService: SeatRealtimeService,
    private readonly paymentProviderRegistry: PaymentProviderRegistryService,
    private readonly ticketIssuanceService: TicketIssuanceService,
    private readonly realtimePublisher: RealtimeEventPublisher,
    private readonly outboxProcessor: EventOutboxProcessor,
    private readonly auditService: AuditService,
  ) {}

  async resolveCancellationPolicy(
    tx: DbExecutor,
    branchId: string,
  ): Promise<CancellationPolicySnapshotDto> {
    const [[branchCfgRow], [globalSettingRow]] = await Promise.all([
      tx
        .select({ metadata: branchSettings.metadata })
        .from(branchSettings)
        .where(eq(branchSettings.branchId, branchId))
        .limit(1),
      tx
        .select({ value: systemSettings.value })
        .from(systemSettings)
        .where(eq(systemSettings.key, 'booking.cancellation_policy'))
        .limit(1),
    ]);

    const branchPolicy =
      branchCfgRow?.metadata &&
      typeof branchCfgRow.metadata === 'object' &&
      'cancellationPolicy' in branchCfgRow.metadata
        ? (branchCfgRow.metadata.cancellationPolicy as Record<string, unknown> | undefined)
        : undefined;

    const globalPolicy =
      globalSettingRow?.value && typeof globalSettingRow.value === 'object'
        ? (globalSettingRow.value as Record<string, unknown>)
        : undefined;

    const source = branchPolicy ?? globalPolicy;
    const allowCustomerCancellation = source?.allowCustomerCancellation === true;
    const rawCutoff = Number(source?.cancellationCutoffMinutes ?? 0);
    const cancellationCutoffMinutes =
      Number.isFinite(rawCutoff) && rawCutoff > 0 ? Math.round(rawCutoff) : 0;

    const activeAdapter = this.paymentProviderRegistry.getAdapter();
    const automaticRefundSupported = Boolean(
      activeAdapter?.isConfigured() && activeAdapter.supportsAutomaticRefund(),
    );

    const policySummary = allowCustomerCancellation
      ? `Confirmed bookings may be requested for cancellation up to ${cancellationCutoffMinutes} minutes before showtime.`
      : 'Unpaid pending bookings may be cancelled before payment. Confirmed tickets are final unless eligible under cinema support review.';

    return {
      allowCustomerCancellation,
      cancellationCutoffMinutes,
      automaticRefundSupported,
      policySummary,
    };
  }

  async quoteBookingPrice(
    dto: QuoteBookingPriceDto,
    actor: AuthenticatedUserContext,
  ): Promise<{
    holdGroupId: string;
    showtimeId: string;
    expiresAt: string;
    breakdown: BookingPriceBreakdownDto;
    cancellationPolicy: CancellationPolicySnapshotDto;
  }> {
    const db = this.databaseService.getClient();
    const nowRes = await db.execute<{ db_now: string | Date }>(sql`SELECT NOW() AS db_now`);
    const dbNow = nowRes.rows?.[0]?.db_now ? new Date(nowRes.rows[0].db_now) : new Date();

    const holdRows = await db
      .select()
      .from(seatHolds)
      .where(eq(seatHolds.holdGroupId, dto.holdGroupId))
      .orderBy(asc(seatHolds.seatId));

    if (holdRows.length === 0) {
      throw new NotFoundException({
        error: BookingErrorCode.HoldNotFound,
        message: 'Requested seat hold was not found.',
      });
    }

    const owned = holdRows.every((h) => h.customerId === actor.id || h.actorUserId === actor.id);
    if (!owned) {
      throw new ForbiddenException({
        error: BookingErrorCode.HoldNotOwned,
        message: 'You do not own this seat hold.',
      });
    }

    if (holdRows.some((h) => h.showtimeId !== dto.showtimeId)) {
      throw new BadRequestException({
        error: BookingErrorCode.HoldNotFound,
        message: 'Seat hold does not match the specified showtime.',
      });
    }

    const firstHold = holdRows[0]!;
    if (firstHold.status === 'CONSUMED' || firstHold.bookingId) {
      throw new ConflictException({
        error: BookingErrorCode.HoldAlreadyConverted,
        message: 'This seat hold has already been converted into a booking.',
      });
    }

    if (
      firstHold.status !== 'ACTIVE' ||
      firstHold.releasedAt !== null ||
      firstHold.expiresAt <= dbNow
    ) {
      throw new ConflictException({
        error: BookingErrorCode.HoldExpired,
        message: 'Your seat hold has expired. Please select available seats again.',
      });
    }

    const [showtimeJoin] = await db
      .select({
        showtime: showtimes,
        branchTimezone: branches.timezone,
        branchCurrency: branches.currency,
        branchStatus: branches.status,
      })
      .from(showtimes)
      .innerJoin(branches, eq(branches.id, showtimes.branchId))
      .where(eq(showtimes.id, dto.showtimeId))
      .limit(1);

    if (
      !showtimeJoin ||
      showtimeJoin.branchStatus !== 'ACTIVE' ||
      showtimeJoin.showtime.status === 'CANCELLED' ||
      showtimeJoin.showtime.status === 'COMPLETED' ||
      showtimeJoin.showtime.endTime <= dbNow
    ) {
      throw new ConflictException({
        error: BookingErrorCode.ShowtimeNotBookable,
        message: 'This showtime is no longer available for booking.',
      });
    }

    const [calculated, cancellationPolicy] = await Promise.all([
      this.pricingService.calculateWithinExecutor(db, {
        branchId: showtimeJoin.showtime.branchId,
        branchTimezone: showtimeJoin.branchTimezone,
        branchCurrency: showtimeJoin.branchCurrency,
        movieId: showtimeJoin.showtime.movieId,
        showtimeId: dto.showtimeId,
        screenId: showtimeJoin.showtime.screenId,
        showtimeStart: showtimeJoin.showtime.startTime,
        pricingCurrency: showtimeJoin.showtime.pricingCurrency,
        customerId: actor.id,
        seatIds: holdRows.map((h) => h.seatId),
        promoCode: dto.promoCode,
        dbNow,
        lockDiscountRowForConsumption: false,
      }),
      this.resolveCancellationPolicy(db, showtimeJoin.showtime.branchId),
    ]);

    return {
      holdGroupId: dto.holdGroupId,
      showtimeId: dto.showtimeId,
      expiresAt: firstHold.expiresAt.toISOString(),
      breakdown: calculated.breakdown,
      cancellationPolicy,
    };
  }

  async createBookingFromHold(
    dto: CreateBookingFromHoldDto,
    actor: AuthenticatedUserContext,
    headerIdempotencyKey: string | undefined,
    meta?: { ipAddress?: string | null; userAgent?: string | null },
  ): Promise<BookingDetailDto> {
    const db = this.databaseService.getClient();
    const idempotencyKey = headerIdempotencyKey?.trim() || dto.idempotencyKey?.trim();

    let createdNewBooking = false;
    let bookingIdForEvents = '';
    let bookingRefForEvents = '';
    let branchIdForAudit: string | null = null;
    let totalAmountForEvent = '0.00';
    let currencyForEvent = 'BDT';

    let outcome: { bookingId: string; detail?: BookingDetailDto };

    try {
      outcome = await db.transaction(async (tx) => {
        const nowRes = await tx.execute<{ db_now: string | Date }>(sql`SELECT NOW() AS db_now`);
        const dbNow = nowRes.rows?.[0]?.db_now ? new Date(nowRes.rows[0].db_now) : new Date();

        const idemResult = await this.idempotencyService.runWithinTransaction<{
          bookingId: string;
        }>(tx, {
          actorUserId: actor.id,
          operation: 'BOOKING_CREATE',
          idempotencyKey,
          payload: {
            holdGroupId: dto.holdGroupId,
            showtimeId: dto.showtimeId,
            promoCode: dto.promoCode ?? null,
          },
          dbNow,
          execute: async () => {
            // 1. Lock all holds in deterministic seat order
            const holdRows = await tx
              .select()
              .from(seatHolds)
              .where(eq(seatHolds.holdGroupId, dto.holdGroupId))
              .orderBy(asc(seatHolds.seatId))
              .for('update');

            if (holdRows.length === 0) {
              throw new NotFoundException({
                error: BookingErrorCode.HoldNotFound,
                message: 'Requested seat hold does not exist.',
              });
            }

            const owned = holdRows.every(
              (h) => h.customerId === actor.id || h.actorUserId === actor.id,
            );
            if (!owned) {
              throw new ForbiddenException({
                error: BookingErrorCode.HoldNotOwned,
                message: 'You cannot create a booking from another customer hold.',
              });
            }

            if (holdRows.some((h) => h.showtimeId !== dto.showtimeId)) {
              throw new BadRequestException({
                error: BookingErrorCode.HoldNotFound,
                message: 'Requested seat hold does not belong to the target showtime.',
              });
            }

            const existingBookingId = holdRows.find((h) => h.bookingId)?.bookingId;
            if (existingBookingId || holdRows.some((h) => h.status === 'CONSUMED')) {
              throw new ConflictException({
                error: BookingErrorCode.HoldAlreadyConverted,
                message: 'A booking has already been created from this seat hold.',
              });
            }

            if (
              holdRows.some(
                (h) => h.status !== 'ACTIVE' || h.releasedAt !== null || h.expiresAt <= dbNow,
              )
            ) {
              throw new ConflictException({
                error: BookingErrorCode.HoldExpired,
                message: 'Seat hold has expired or was released. Please choose seats again.',
              });
            }

            // 2. Fetch and validate showtime, branch, movie, cinema, screen
            const [stContext] = await tx
              .select({
                showtime: showtimes,
                branchName: branches.name,
                branchTimezone: branches.timezone,
                branchCurrency: branches.currency,
                branchStatus: branches.status,
                cinemaName: cinemas.name,
                screenName: screens.name,
                movieTitle: movies.title,
                movieStatus: movies.status,
              })
              .from(showtimes)
              .innerJoin(branches, eq(branches.id, showtimes.branchId))
              .innerJoin(screens, eq(screens.id, showtimes.screenId))
              .innerJoin(cinemas, eq(cinemas.id, screens.cinemaId))
              .innerJoin(movies, eq(movies.id, showtimes.movieId))
              .where(eq(showtimes.id, dto.showtimeId))
              .limit(1);

            if (!stContext || stContext.branchStatus !== 'ACTIVE') {
              throw new ConflictException({
                error: BookingErrorCode.ShowtimeNotBookable,
                message: 'This branch or showtime is no longer available.',
              });
            }

            const allowedShowtimeStatuses = new Set(['PUBLISHED', 'SCHEDULED', 'ACTIVE']);
            if (
              !allowedShowtimeStatuses.has(stContext.showtime.status) ||
              stContext.showtime.startTime <= dbNow ||
              stContext.movieStatus === 'DRAFT' ||
              stContext.movieStatus === 'ARCHIVED'
            ) {
              throw new ConflictException({
                error: BookingErrorCode.ShowtimeNotBookable,
                message: 'Showtime is closed, cancelled, or has already started.',
              });
            }

            // 3. Lock all showtime seats deterministically & verify HELD status
            const seatIds = holdRows.map((h) => h.seatId).sort();
            const lockedShowtimeSeats = await tx
              .select()
              .from(showtimeSeats)
              .where(
                and(
                  eq(showtimeSeats.showtimeId, dto.showtimeId),
                  inArray(showtimeSeats.seatId, seatIds),
                ),
              )
              .orderBy(asc(showtimeSeats.seatId))
              .for('update');

            if (lockedShowtimeSeats.length !== seatIds.length) {
              throw new ConflictException({
                error: BookingErrorCode.ShowtimeNotBookable,
                message: 'One or more held seats are missing from showtime inventory.',
              });
            }

            for (const invSeat of lockedShowtimeSeats) {
              if (invSeat.status !== 'HELD' || invSeat.bookingId !== null) {
                throw new ConflictException({
                  error: BookingErrorCode.HoldExpired,
                  message: `Seat ${invSeat.seatLabelSnapshot ?? invSeat.seatId} is no longer held for booking.`,
                });
              }
            }

            // 4. Calculate server-authoritative pricing & lock discount row if used
            const pricing = await this.pricingService.calculateWithinExecutor(tx, {
              branchId: stContext.showtime.branchId,
              branchTimezone: stContext.branchTimezone,
              branchCurrency: stContext.branchCurrency,
              movieId: stContext.showtime.movieId,
              showtimeId: dto.showtimeId,
              screenId: stContext.showtime.screenId,
              showtimeStart: stContext.showtime.startTime,
              pricingCurrency: stContext.showtime.pricingCurrency,
              customerId: actor.id,
              seatIds,
              promoCode: dto.promoCode,
              dbNow,
              lockDiscountRowForConsumption: true,
            });

            if (pricing.discountRow) {
              const updatedDiscounts = await tx
                .update(discounts)
                .set({
                  usageCount: sql`${discounts.usageCount} + 1`,
                })
                .where(
                  and(
                    eq(discounts.id, pricing.discountRow.id),
                    sql`(${discounts.usageLimit} IS NULL OR ${discounts.usageCount} < ${discounts.usageLimit})`,
                  ),
                )
                .returning({ id: discounts.id });

              if (updatedDiscounts.length === 0) {
                throw new ConflictException({
                  error: BookingErrorCode.PromoUsageExceeded,
                  message: `Promo code ${pricing.discountRow.code} usage limit was reached concurrently.`,
                });
              }
            }

            // 5. Snapshot customer profile & movie poster
            const [[customerRow], [profileRow], [posterRow], cancellationPolicy] =
              await Promise.all([
                tx.select().from(users).where(eq(users.id, actor.id)).limit(1),
                tx.select().from(userProfiles).where(eq(userProfiles.userId, actor.id)).limit(1),
                tx
                  .select({ url: movieMedia.url })
                  .from(movieMedia)
                  .where(
                    and(
                      eq(movieMedia.movieId, stContext.showtime.movieId),
                      eq(movieMedia.mediaType, 'POSTER'),
                    ),
                  )
                  .orderBy(desc(movieMedia.isPrimary))
                  .limit(1),
                this.resolveCancellationPolicy(tx, stContext.showtime.branchId),
              ]);

            const customerDisplay =
              profileRow?.displayName ||
              [profileRow?.firstName, profileRow?.lastName].filter(Boolean).join(' ') ||
              customerRow?.email ||
              'Scenovix Guest';

            const pendingTtlMs = Math.max(
              180_000,
              Number(process.env.BOOKING_PENDING_TTL_SECONDS ?? 900) * 1000,
            );
            const rawExpiry = new Date(dbNow.getTime() + pendingTtlMs);
            const bookingExpiresAt =
              rawExpiry < stContext.showtime.startTime ? rawExpiry : stContext.showtime.startTime;

            const bookingReference = generateBookingReference();
            this.stateMachine.assertCanTransition(null, 'PENDING', bookingReference);

            const [createdBooking] = await tx
              .insert(bookings)
              .values({
                bookingReference,
                holdGroupId: dto.holdGroupId,
                customerId: actor.id,
                branchId: stContext.showtime.branchId,
                showtimeId: dto.showtimeId,
                channel: 'ONLINE',
                status: 'PENDING',
                paymentStatusSnapshot: 'PENDING',
                subtotal: pricing.breakdown.seatSubtotal,
                discountAmount: pricing.breakdown.discountAmount,
                serviceFeeAmount: pricing.breakdown.serviceFeeAmount,
                taxAmount: pricing.breakdown.taxAmount,
                totalAmount: pricing.breakdown.totalAmount,
                currency: pricing.breakdown.currency,
                customerNameSnapshot: customerDisplay,
                customerEmailSnapshot: customerRow?.email ?? null,
                customerPhoneSnapshot: customerRow?.phone ?? null,
                movieIdSnapshot: stContext.showtime.movieId,
                movieTitleSnapshot: stContext.movieTitle,
                posterUrlSnapshot: posterRow?.url ?? null,
                branchNameSnapshot: stContext.branchName,
                branchTimezoneSnapshot: stContext.branchTimezone,
                cinemaNameSnapshot: stContext.cinemaName,
                screenNameSnapshot: stContext.screenName,
                layoutVersionIdSnapshot: stContext.showtime.layoutVersionId,
                showtimeStartSnapshot: stContext.showtime.startTime,
                showtimeEndSnapshot: stContext.showtime.endTime,
                priceBreakdownSnapshot: pricing.breakdown as unknown as Record<string, unknown>,
                cancellationPolicySnapshot: cancellationPolicy as unknown as Record<
                  string,
                  unknown
                >,
                expiresAt: bookingExpiresAt,
              })
              .returning();

            await tx.insert(bookingSeats).values(
              pricing.pricedSeats.map((s) => ({
                bookingId: createdBooking!.id,
                showtimeId: dto.showtimeId,
                showtimeSeatId: s.showtimeSeatId,
                seatId: s.seatId,
                seatLabelSnapshot: s.seatLabel,
                rowLabelSnapshot: s.rowLabel,
                sectionNameSnapshot: s.sectionName,
                categoryNameSnapshot: s.categoryName,
                unitPriceSnapshot: s.unitPrice,
                ticketPrice: s.ticketPrice,
                currency: s.currency,
              })),
            );

            if (pricing.discountRow && pricing.breakdown.appliedDiscount) {
              await tx.insert(bookingDiscounts).values({
                bookingId: createdBooking!.id,
                discountId: pricing.discountRow.id,
                codeSnapshot: pricing.discountRow.code,
                discountAmount: pricing.breakdown.appliedDiscount.discountAmount,
                currency: pricing.breakdown.currency,
              });
            }

            await tx.insert(bookingStatusHistory).values({
              bookingId: createdBooking!.id,
              fromStatus: null,
              toStatus: 'PENDING',
              actorType: 'CUSTOMER',
              changedByUserId: actor.id,
              reason: 'Booking created from temporary seat hold awaiting payment.',
              correlationId: idempotencyKey ?? createdBooking!.id,
              metadata: {
                holdGroupId: dto.holdGroupId,
                seatCount: pricing.pricedSeats.length,
              },
            });

            // Transition seat_holds ACTIVE -> CONSUMED and bind showtime_seats to bookingId while keeping status='HELD'.
            await tx
              .update(seatHolds)
              .set({
                status: 'CONSUMED',
                bookingId: createdBooking!.id,
                consumedAt: dbNow,
                releasedAt: dbNow,
              })
              .where(
                inArray(
                  seatHolds.id,
                  holdRows.map((h) => h.id),
                ),
              );

            await tx
              .update(showtimeSeats)
              .set({
                bookingId: createdBooking!.id,
              })
              .where(
                and(
                  eq(showtimeSeats.showtimeId, dto.showtimeId),
                  inArray(showtimeSeats.seatId, seatIds),
                ),
              );

            createdNewBooking = true;
            bookingIdForEvents = createdBooking!.id;
            bookingRefForEvents = createdBooking!.bookingReference;
            branchIdForAudit = createdBooking!.branchId;
            totalAmountForEvent = createdBooking!.totalAmount;
            currencyForEvent = createdBooking!.currency;

            await this.realtimePublisher.enqueueOutboxWithinTx(tx, {
              eventType: 'booking.created',
              aggregateType: 'BOOKING',
              aggregateId: createdBooking!.id,
              branchId: createdBooking!.branchId,
              showtimeId: createdBooking!.showtimeId,
              correlationId: createdBooking!.bookingReference,
              idempotencyKey: `booking.created:${createdBooking!.id}`,
              targetRooms: [
                RealtimeRoomBuilder.booking(createdBooking!.id),
                RealtimeRoomBuilder.user(actor.id),
                RealtimeRoomBuilder.branch(createdBooking!.branchId),
                RealtimeRoomBuilder.adminGlobal(),
              ],
              payload: {
                bookingId: createdBooking!.id,
                bookingReference: createdBooking!.bookingReference,
                status: createdBooking!.status,
                channel: createdBooking!.channel,
                totalAmount: createdBooking!.totalAmount,
                currency: createdBooking!.currency,
              },
            });

            return {
              statusCode: 201,
              result: {
                bookingId: createdBooking!.id,
              },
            };
          },
        });

        const detail = await this.loadBookingDetailWithinExecutor(
          tx,
          idemResult.result.bookingId,
          actor.id,
        );
        return {
          bookingId: idemResult.result.bookingId,
          detail,
        };
      });
    } catch (error) {
      const { code, constraint } = getPgConstraint(error);
      if (code === '23505' && constraint === 'bookings_active_hold_group_unique_idx') {
        throw new ConflictException({
          error: BookingErrorCode.HoldAlreadyConverted,
          message: 'Another concurrent checkout already converted this hold into a booking.',
        });
      }
      if (code === '23505' && constraint === 'inventory_idem_actor_op_key_unique_idx') {
        throw new ConflictException({
          error: BookingErrorCode.IdempotencyConflict,
          message: 'Concurrent request with the same Idempotency-Key is already processing.',
        });
      }
      throw error;
    }

    if (createdNewBooking && bookingIdForEvents) {
      this.outboxProcessor.scheduleImmediateFlush();

      await this.auditService.record({
        actorUserId: actor.id,
        branchId: branchIdForAudit,
        action: 'BOOKING_CREATED',
        resourceType: 'booking',
        resourceId: bookingIdForEvents,
        afterState: {
          bookingReference: bookingRefForEvents,
          holdGroupId: dto.holdGroupId,
          showtimeId: dto.showtimeId,
          totalAmount: totalAmountForEvent,
          currency: currencyForEvent,
        },
        ipAddress: meta?.ipAddress,
        userAgent: meta?.userAgent,
      });

      await this.notificationService.notifyPostCommit({
        userId: actor.id,
        type: 'BOOKING_CREATED',
        title: `Booking ${bookingRefForEvents} ready for payment`,
        bookingId: bookingIdForEvents,
        bookingReference: bookingRefForEvents,
        payload: {
          totalAmount: totalAmountForEvent,
          currency: currencyForEvent,
        },
      });
    }

    if (outcome.detail) {
      return outcome.detail;
    }
    return this.getCustomerBookingDetail(outcome.bookingId, actor.id);
  }

  async listCustomerBookings(
    customerId: string,
    query: ListCustomerBookingsQueryDto,
  ): Promise<PaginatedResponse<BookingSummaryDto>> {
    const db = this.databaseService.getClient();
    const page = query.page ?? 1;
    const limit = query.limit ?? 10;
    const offset = (page - 1) * limit;

    const conditions = [eq(bookings.customerId, customerId)];
    if (query.status) {
      conditions.push(eq(bookings.status, query.status));
    }

    const whereClause = and(...conditions);

    const [rows, countRows] = await Promise.all([
      db
        .select()
        .from(bookings)
        .where(whereClause)
        .orderBy(desc(bookings.createdAt))
        .limit(limit)
        .offset(offset),
      db
        .select({ total: sql<number>`count(*)::int` })
        .from(bookings)
        .where(whereClause),
    ]);
    const total = countRows[0]?.total ?? 0;

    if (rows.length === 0) {
      return {
        items: [],
        meta: { page, limit, totalItems: total, totalPages: Math.max(1, Math.ceil(total / limit)) },
      };
    }

    const bookingIds = rows.map((r) => r.id);
    const seatRows = await db
      .select()
      .from(bookingSeats)
      .where(inArray(bookingSeats.bookingId, bookingIds))
      .orderBy(asc(bookingSeats.seatLabelSnapshot));

    const seatsByBooking = new Map<string, string[]>();
    for (const s of seatRows) {
      const list = seatsByBooking.get(s.bookingId) ?? [];
      list.push(s.seatLabelSnapshot);
      seatsByBooking.set(s.bookingId, list);
    }

    const items: BookingSummaryDto[] = rows.map((b) => {
      const labels = seatsByBooking.get(b.id) ?? [];
      return {
        id: b.id,
        bookingReference: b.bookingReference,
        status: b.status as BookingStatusValue,
        paymentStatus: b.paymentStatusSnapshot as PaymentStatusValue,
        channel: b.channel,
        movieTitle: b.movieTitleSnapshot ?? 'Scenovix Screening',
        posterUrl: b.posterUrlSnapshot ?? null,
        branchId: b.branchId,
        branchName: b.branchNameSnapshot ?? 'Scenovix Cinema',
        branchTimezone: b.branchTimezoneSnapshot ?? 'UTC',
        cinemaName: b.cinemaNameSnapshot ?? 'Main Multiplex',
        screenName: b.screenNameSnapshot ?? 'Screen 1',
        showtimeId: b.showtimeId,
        showtimeStart: (b.showtimeStartSnapshot ?? b.createdAt).toISOString(),
        showtimeEnd: (b.showtimeEndSnapshot ?? b.createdAt).toISOString(),
        seatCount: labels.length,
        seatLabels: labels,
        totalAmount: b.totalAmount,
        currency: b.currency,
        requiresManualReview: b.requiresManualReview,
        expiresAt: b.expiresAt ? b.expiresAt.toISOString() : null,
        confirmedAt: b.confirmedAt ? b.confirmedAt.toISOString() : null,
        cancelledAt: b.cancelledAt ? b.cancelledAt.toISOString() : null,
        createdAt: b.createdAt.toISOString(),
      };
    });

    const totalItems = total ?? 0;
    return {
      items,
      meta: {
        page,
        limit,
        totalItems,
        totalPages: Math.max(1, Math.ceil(totalItems / limit)),
      },
    };
  }

  async getCustomerBookingDetail(bookingId: string, customerId: string): Promise<BookingDetailDto> {
    const db = this.databaseService.getClient();
    return this.loadBookingDetailWithinExecutor(db, bookingId, customerId);
  }

  async loadBookingDetailWithinExecutor(
    executor: DbExecutor,
    bookingId: string,
    expectedCustomerId?: string,
  ): Promise<BookingDetailDto> {
    const nowRes = await executor.execute<{ db_now: string | Date }>(sql`SELECT NOW() AS db_now`);
    const dbNow = nowRes.rows?.[0]?.db_now ? new Date(nowRes.rows[0].db_now) : new Date();

    const [bookingRow] = await executor
      .select()
      .from(bookings)
      .where(eq(bookings.id, bookingId))
      .limit(1);

    if (!bookingRow) {
      throw new NotFoundException({
        error: BookingErrorCode.BookingNotFound,
        message: 'Booking was not found.',
      });
    }

    if (expectedCustomerId && bookingRow.customerId !== expectedCustomerId) {
      throw new ForbiddenException({
        error: BookingErrorCode.BookingNotOwned,
        message: 'You are not authorized to view this booking.',
      });
    }

    const [seatRows, paymentRows, refundRows, historyRows] = await Promise.all([
      executor
        .select()
        .from(bookingSeats)
        .where(eq(bookingSeats.bookingId, bookingRow.id))
        .orderBy(asc(bookingSeats.seatLabelSnapshot)),
      executor
        .select()
        .from(payments)
        .where(eq(payments.bookingId, bookingRow.id))
        .orderBy(desc(payments.createdAt)),
      executor
        .select()
        .from(refunds)
        .where(eq(refunds.bookingId, bookingRow.id))
        .orderBy(desc(refunds.createdAt)),
      executor
        .select()
        .from(bookingStatusHistory)
        .where(eq(bookingStatusHistory.bookingId, bookingRow.id))
        .orderBy(asc(bookingStatusHistory.createdAt)),
    ]);

    const seatLabels = seatRows.map((s) => s.seatLabelSnapshot);
    const defaultBreakdown: BookingPriceBreakdownDto = {
      seatCount: seatRows.length,
      seatSubtotal: bookingRow.subtotal,
      categoryAdjustmentSummary: `${seatRows.length} seat(s)`,
      discountAmount: bookingRow.discountAmount,
      appliedDiscount: null,
      serviceFeeAmount: bookingRow.serviceFeeAmount,
      taxRatePercent: '0.00',
      taxAmount: bookingRow.taxAmount,
      totalAmount: bookingRow.totalAmount,
      currency: bookingRow.currency,
      pricingRuleNotes: [],
    };

    const priceBreakdown =
      (bookingRow.priceBreakdownSnapshot as BookingPriceBreakdownDto | null) ?? defaultBreakdown;
    const cancellationPolicy =
      (bookingRow.cancellationPolicySnapshot as CancellationPolicySnapshotDto | null) ??
      (await this.resolveCancellationPolicy(executor, bookingRow.branchId));

    return {
      id: bookingRow.id,
      bookingReference: bookingRow.bookingReference,
      receiptNumber: bookingRow.receiptNumber ?? null,
      holdGroupId: bookingRow.holdGroupId ?? null,
      layoutVersionId: bookingRow.layoutVersionIdSnapshot ?? null,
      status: bookingRow.status as BookingStatusValue,
      paymentStatus: bookingRow.paymentStatusSnapshot as PaymentStatusValue,
      channel: bookingRow.channel,
      movieTitle: bookingRow.movieTitleSnapshot ?? 'Scenovix Screening',
      posterUrl: bookingRow.posterUrlSnapshot ?? null,
      branchId: bookingRow.branchId,
      branchName: bookingRow.branchNameSnapshot ?? 'Scenovix Cinema',
      branchTimezone: bookingRow.branchTimezoneSnapshot ?? 'UTC',
      cinemaName: bookingRow.cinemaNameSnapshot ?? 'Main Multiplex',
      screenName: bookingRow.screenNameSnapshot ?? 'Screen 1',
      showtimeId: bookingRow.showtimeId,
      showtimeStart: (bookingRow.showtimeStartSnapshot ?? bookingRow.createdAt).toISOString(),
      showtimeEnd: (bookingRow.showtimeEndSnapshot ?? bookingRow.createdAt).toISOString(),
      seatCount: seatRows.length,
      seatLabels,
      customerNameSnapshot: bookingRow.customerNameSnapshot ?? null,
      customerEmailSnapshot: bookingRow.customerEmailSnapshot ?? null,
      customerPhoneSnapshot: bookingRow.customerPhoneSnapshot ?? null,
      subtotal: bookingRow.subtotal,
      discountAmount: bookingRow.discountAmount,
      serviceFeeAmount: bookingRow.serviceFeeAmount,
      taxAmount: bookingRow.taxAmount,
      totalAmount: bookingRow.totalAmount,
      currency: bookingRow.currency,
      priceBreakdown,
      cancellationPolicy,
      requiresManualReview: bookingRow.requiresManualReview,
      reconciliationNote: bookingRow.reconciliationNote ?? null,
      expiresAt: bookingRow.expiresAt ? bookingRow.expiresAt.toISOString() : null,
      confirmedAt: bookingRow.confirmedAt ? bookingRow.confirmedAt.toISOString() : null,
      cancelledAt: bookingRow.cancelledAt ? bookingRow.cancelledAt.toISOString() : null,
      createdAt: bookingRow.createdAt.toISOString(),
      serverNow: dbNow.toISOString(),
      checkoutOptions: this.paymentProviderRegistry.getCheckoutOptions(),
      seats: seatRows.map((s) => ({
        id: s.id,
        seatId: s.seatId,
        showtimeSeatId: s.showtimeSeatId,
        seatLabel: s.seatLabelSnapshot,
        rowLabel: s.rowLabelSnapshot ?? null,
        sectionName: s.sectionNameSnapshot ?? null,
        categoryName: s.categoryNameSnapshot,
        unitPrice: s.unitPriceSnapshot ?? s.ticketPrice,
        ticketPrice: s.ticketPrice,
        currency: s.currency,
      })),
      payments: paymentRows.map((p) => ({
        id: p.id,
        provider: p.provider,
        paymentMethod: p.paymentMethod as PaymentMethodValue,
        status: p.status as PaymentStatusValue,
        amount: p.amount,
        currency: p.currency,
        providerReference: p.providerReference ?? null,
        gatewayUrl: p.gatewayUrl ?? null,
        failureReason: p.failureReason ?? null,
        expiresAt: p.expiresAt ? p.expiresAt.toISOString() : null,
        paidAt: p.paidAt ? p.paidAt.toISOString() : null,
        verifiedAt: p.verifiedAt ? p.verifiedAt.toISOString() : null,
        createdAt: p.createdAt.toISOString(),
      })),
      refunds: refundRows.map((r) => ({
        id: r.id,
        paymentId: r.paymentId,
        amount: r.amount,
        currency: r.currency,
        reason: r.reason,
        status: r.status,
        providerReference: r.providerReference ?? null,
        failureReason: r.failureReason ?? null,
        processedAt: r.processedAt ? r.processedAt.toISOString() : null,
        createdAt: r.createdAt.toISOString(),
      })),
      statusHistory: historyRows.map((h) => ({
        id: h.id,
        fromStatus: (h.fromStatus as BookingStatusValue | null) ?? null,
        toStatus: h.toStatus as BookingStatusValue,
        actorType: h.actorType,
        changedByUserId: h.changedByUserId ?? null,
        reason: h.reason ?? null,
        correlationId: h.correlationId ?? null,
        createdAt: h.createdAt.toISOString(),
      })),
    };
  }

  /**
   * Cancels an unpaid PENDING booking and atomically restores its held seats to AVAILABLE.
   * For CONFIRMED bookings, enforces strict business policy (must use refund endpoint when supported).
   */
  async cancelUnpaidBooking(
    bookingId: string,
    actor: AuthenticatedUserContext,
    reason?: string,
    meta?: { ipAddress?: string | null; userAgent?: string | null },
    options?: { skipOwnershipCheck?: boolean; actorType?: 'CUSTOMER' | 'EMPLOYEE' },
  ): Promise<BookingDetailDto> {
    const db = this.databaseService.getClient();
    const actorType = options?.actorType ?? 'CUSTOMER';

    const txOutcome = await db.transaction(async (tx) => {
      const nowRes = await tx.execute<{ db_now: string | Date }>(sql`SELECT NOW() AS db_now`);
      const dbNow = nowRes.rows?.[0]?.db_now ? new Date(nowRes.rows[0].db_now) : new Date();

      const [bookingRow] = await tx
        .select()
        .from(bookings)
        .where(eq(bookings.id, bookingId))
        .for('update')
        .limit(1);

      if (!bookingRow) {
        throw new NotFoundException({
          error: BookingErrorCode.BookingNotFound,
          message: 'Booking was not found.',
        });
      }

      if (!options?.skipOwnershipCheck && bookingRow.customerId !== actor.id) {
        throw new ForbiddenException({
          error: BookingErrorCode.BookingNotOwned,
          message: 'You are not authorized to cancel this booking.',
        });
      }

      if (bookingRow.status === 'CANCELLED') {
        const detail = await this.loadBookingDetailWithinExecutor(
          tx,
          bookingId,
          options?.skipOwnershipCheck ? undefined : actor.id,
        );
        return { detail, postCommitEvent: null, wasNewlyCancelled: false, bookingRow };
      }

      if (bookingRow.status === 'CONFIRMED') {
        throw new ConflictException({
          error: BookingErrorCode.CancellationNotPermitted,
          message:
            'Confirmed bookings require eligible refund processing via support or the refund workflow rather than unpaid cancellation.',
        });
      }

      this.stateMachine.assertCanTransition(
        bookingRow.status as BookingStatusValue,
        'CANCELLED',
        bookingRow.bookingReference,
      );

      // Cancel any unpaid pending/processing payments associated with this booking
      await tx
        .update(payments)
        .set({
          status: 'CANCELLED',
          failureReason: reason || 'Cancelled by customer prior to payment completion.',
        })
        .where(
          and(
            eq(payments.bookingId, bookingRow.id),
            inArray(payments.status, ['PENDING', 'PROCESSING']),
          ),
        );

      const lockedSeats = await tx
        .select()
        .from(showtimeSeats)
        .where(
          and(
            eq(showtimeSeats.showtimeId, bookingRow.showtimeId),
            eq(showtimeSeats.bookingId, bookingRow.id),
          ),
        )
        .orderBy(asc(showtimeSeats.seatId))
        .for('update');

      const heldSeatIds = lockedSeats.filter((s) => s.status === 'HELD').map((s) => s.seatId);
      let restoredSeats: Array<typeof showtimeSeats.$inferSelect> = [];
      let realtimePayload: {
        showtimeId: string;
        eventVersion: number;
        seats: PostCommitSeatChange[];
      } | null = null;

      if (heldSeatIds.length > 0) {
        restoredSeats = await tx
          .update(showtimeSeats)
          .set({
            status: 'AVAILABLE',
            bookingId: null,
            version: sql`${showtimeSeats.version} + 1`,
          })
          .where(
            and(
              eq(showtimeSeats.showtimeId, bookingRow.showtimeId),
              inArray(showtimeSeats.seatId, heldSeatIds),
            ),
          )
          .returning();

        const [bumped] = await tx
          .update(showtimes)
          .set({ inventoryVersion: sql`${showtimes.inventoryVersion} + 1` })
          .where(eq(showtimes.id, bookingRow.showtimeId))
          .returning({ inventoryVersion: showtimes.inventoryVersion });

        realtimePayload = {
          showtimeId: bookingRow.showtimeId,
          eventVersion: bumped?.inventoryVersion ?? 1,
          seats: restoredSeats.map((s) => ({
            seatId: s.seatId,
            seatLabel: s.seatLabelSnapshot ?? s.seatId,
            state: 'AVAILABLE',
            expiresAt: null,
            seatVersion: s.version,
          })),
        };
      }

      await tx
        .update(bookings)
        .set({
          status: 'CANCELLED',
          paymentStatusSnapshot: 'CANCELLED',
          cancelledAt: dbNow,
        })
        .where(eq(bookings.id, bookingRow.id));

      await tx.insert(bookingStatusHistory).values({
        bookingId: bookingRow.id,
        fromStatus: bookingRow.status as BookingStatusValue,
        toStatus: 'CANCELLED',
        actorType,
        changedByUserId: actor.id,
        reason:
          reason ||
          (actorType === 'EMPLOYEE'
            ? 'Unpaid POS booking cancelled by branch staff.'
            : 'Unpaid booking cancelled by customer.'),
        correlationId: bookingRow.bookingReference,
      });

      const revokedTicketIds = await this.ticketIssuanceService.syncBookingTicketsWithinTx(tx, {
        bookingId: bookingRow.id,
        targetTicketStatus: 'CANCELLED',
        actorType,
        actorUserId: actor.id,
        reason: reason || 'Booking cancelled.',
        correlationId: bookingRow.bookingReference,
        dbNow,
      });

      if (realtimePayload) {
        await this.seatRealtimeService.enqueueOutboxWithinTx(tx, {
          eventType: 'seat.released',
          branchId: bookingRow.branchId,
          correlationId: bookingRow.bookingReference,
          ...realtimePayload,
        });
      }

      const ownerRooms = bookingRow.customerId
        ? [RealtimeRoomBuilder.user(bookingRow.customerId)]
        : [];
      await this.realtimePublisher.enqueueOutboxWithinTx(tx, {
        eventType: 'booking.cancelled',
        aggregateType: 'BOOKING',
        aggregateId: bookingRow.id,
        branchId: bookingRow.branchId,
        showtimeId: bookingRow.showtimeId,
        correlationId: bookingRow.bookingReference,
        idempotencyKey: `booking.cancelled:${bookingRow.id}`,
        targetRooms: [
          RealtimeRoomBuilder.booking(bookingRow.id),
          RealtimeRoomBuilder.branch(bookingRow.branchId),
          RealtimeRoomBuilder.adminGlobal(),
          ...ownerRooms,
        ],
        payload: {
          bookingId: bookingRow.id,
          bookingReference: bookingRow.bookingReference,
          status: 'CANCELLED',
        },
      });

      if (revokedTicketIds.length > 0) {
        await this.realtimePublisher.enqueueOutboxWithinTx(tx, {
          eventType: 'ticket.cancelled',
          aggregateType: 'TICKET',
          aggregateId: bookingRow.id,
          branchId: bookingRow.branchId,
          showtimeId: bookingRow.showtimeId,
          correlationId: bookingRow.bookingReference,
          idempotencyKey: `ticket.cancelled:${bookingRow.id}`,
          targetRooms: [
            RealtimeRoomBuilder.booking(bookingRow.id),
            RealtimeRoomBuilder.branch(bookingRow.branchId),
            ...ownerRooms,
          ],
          payload: {
            bookingId: bookingRow.id,
            bookingReference: bookingRow.bookingReference,
            revokedCount: revokedTicketIds.length,
          },
        });
      }

      const detail = await this.loadBookingDetailWithinExecutor(
        tx,
        bookingId,
        options?.skipOwnershipCheck ? undefined : actor.id,
      );
      return { detail, postCommitEvent: realtimePayload, wasNewlyCancelled: true, bookingRow };
    });

    if (txOutcome.postCommitEvent) {
      this.seatRealtimeService.emitAfterCommit({
        eventType: 'seat.released',
        ...txOutcome.postCommitEvent,
        outboxEnqueued: true,
      });
    } else if (txOutcome.wasNewlyCancelled) {
      this.outboxProcessor.scheduleImmediateFlush();
    }

    if (txOutcome.wasNewlyCancelled) {
      await this.auditService.record({
        actorUserId: actor.id,
        branchId: txOutcome.bookingRow.branchId,
        action: 'BOOKING_CANCELLED',
        resourceType: 'booking',
        resourceId: bookingId,
        afterState: {
          bookingReference: txOutcome.bookingRow.bookingReference,
          reason: reason || 'Customer cancelled pending booking',
        },
        ipAddress: meta?.ipAddress,
        userAgent: meta?.userAgent,
      });

      await this.notificationService.notifyPostCommit({
        userId: actor.id,
        type: 'BOOKING_CANCELLED',
        title: `Booking ${txOutcome.bookingRow.bookingReference} cancelled`,
        bookingId,
        bookingReference: txOutcome.bookingRow.bookingReference,
        payload: {
          reason: reason || 'Cancelled prior to payment.',
        },
      });
    }

    return txOutcome.detail;
  }
}
