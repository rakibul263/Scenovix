import { randomBytes, randomUUID } from 'node:crypto';

import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  and,
  asc,
  bookingDiscounts,
  bookings,
  bookingSeats,
  bookingStatusHistory,
  branches,
  cashierShifts,
  cinemas,
  desc,
  discounts,
  eq,
  gte,
  ilike,
  inArray,
  lte,
  movieMedia,
  movies,
  or,
  payments,
  paymentTransactions,
  posTerminals,
  screens,
  seatHolds,
  showtimes,
  showtimeSeats,
  sql,
  userProfiles,
  users,
} from '@scenovix/database';
import {
  addMinorUnits,
  type BookingDetailDto,
  BookingErrorCode,
  type BookingStatusValue,
  formatMinorUnitsToDecimal,
  type PaginatedResponse,
  parseDecimalToMinorUnits,
  type PaymentMethodValue,
  type PaymentStatusValue,
  type PosCreateSaleResponseDto,
  type PosDashboardSummaryDto,
  PosErrorCode,
  type PosSaleQuoteResponseDto,
  type PosSaleSummaryDto,
  type PosShowtimeSummaryDto,
  subtractMinorUnits,
  utcToBranchLocalParts,
} from '@scenovix/shared';

import type { AuthenticatedUserContext } from '../../common/interfaces/request-context.interface';
import type { PaymentConfiguration } from '../../config/payment.config';
import { DatabaseService } from '../../database/database.service';
import { AuditService } from '../audit/audit.service';
import { BookingPricingService } from '../bookings/booking-pricing.service';
import { BookingsService } from '../bookings/bookings.service';
import { CatalogueCacheService } from '../catalogue-cache/catalogue-cache.service';
import { InventoryIdempotencyService } from '../inventory/inventory-idempotency.service';
import { type PostCommitSeatChange, SeatRealtimeService } from '../inventory/seat-realtime.service';
import { PaymentProviderRegistryService } from '../payment-providers/payment-provider-registry.service';
import type { RequestRefundDto, VerifyPaymentReturnDto } from '../payments/dto/payments.dto';
import { PaymentService } from '../payments/payment.service';
import { EventOutboxProcessor } from '../realtime/event-outbox.processor';
import { RealtimeRoomBuilder } from '../realtime/realtime.constants';
import { RealtimeEventPublisher } from '../realtime/realtime-event-publisher.service';
import {
  type IssueTicketsWithinTxResult,
  TicketIssuanceService,
} from '../tickets/ticket-issuance.service';
import { TicketNotificationService } from '../tickets/ticket-notification.service';
import type {
  CreatePosSaleDto,
  ListPosSalesQueryDto,
  ListPosShowtimesQueryDto,
  QuotePosSaleDto,
} from './dto/pos.dto';
import { PosAccessService } from './pos-access.service';
import { buildReceiptNumberFromBookingRef, calculateCashTenderSettlement } from './pos-math.utils';
import { PosRealtimeService } from './pos-realtime.service';
import { PosShiftsService } from './pos-shifts.service';

const REF_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

function generateBookingReference(): string {
  const bytes = randomBytes(10);
  let chars = '';
  for (let i = 0; i < 10; i += 1) {
    chars += REF_ALPHABET[bytes[i]! % REF_ALPHABET.length];
  }
  return `SCX-${chars.slice(0, 6)}-${chars.slice(6, 10)}`;
}

@Injectable()
export class PosSalesService {
  constructor(
    private readonly databaseService: DatabaseService,
    private readonly configService: ConfigService,
    private readonly posAccessService: PosAccessService,
    private readonly posShiftsService: PosShiftsService,
    private readonly posRealtimeService: PosRealtimeService,
    private readonly bookingsService: BookingsService,
    private readonly pricingService: BookingPricingService,
    private readonly paymentService: PaymentService,
    private readonly paymentProviderRegistry: PaymentProviderRegistryService,
    private readonly idempotencyService: InventoryIdempotencyService,
    private readonly seatRealtimeService: SeatRealtimeService,
    private readonly ticketIssuanceService: TicketIssuanceService,
    private readonly ticketNotificationService: TicketNotificationService,
    private readonly realtimePublisher: RealtimeEventPublisher,
    private readonly outboxProcessor: EventOutboxProcessor,
    private readonly auditService: AuditService,
    private readonly catalogueCache: CatalogueCacheService,
  ) {}

  async listBranchShowtimes(
    actor: AuthenticatedUserContext,
    query: ListPosShowtimesQueryDto,
  ): Promise<{
    branchId: string;
    branchName: string;
    branchCurrency: string;
    branchTimezone: string;
    showtimes: PosShowtimeSummaryDto[];
  }> {
    const branch = await this.posAccessService.resolveEmployeeBranchContext(actor, query.branchId);
    const cacheKey = `pos:showtimes:${branch.branchId}:${query.movieId ?? 'all'}:${query.date ?? 'all'}:${query.search?.trim() ?? ''}`;
    return this.catalogueCache.getOrSet(
      cacheKey,
      async () => this.computeBranchShowtimes(branch, query),
      8_000,
    );
  }

  private async computeBranchShowtimes(
    branch: {
      branchId: string;
      branchName: string;
      branchCurrency: string;
      branchTimezone: string;
    },
    query: ListPosShowtimesQueryDto,
  ): Promise<{
    branchId: string;
    branchName: string;
    branchCurrency: string;
    branchTimezone: string;
    showtimes: PosShowtimeSummaryDto[];
  }> {
    const db = this.databaseService.getClient();

    const conditions = [
      eq(showtimes.branchId, branch.branchId),
      inArray(showtimes.status, ['PUBLISHED', 'ACTIVE']),
    ];
    if (query.movieId) {
      conditions.push(eq(showtimes.movieId, query.movieId));
    }

    const rows = await db
      .select({
        showtime: showtimes,
        cinemaId: cinemas.id,
        cinemaName: cinemas.name,
        screenName: screens.name,
        screenType: screens.screenType,
        movieTitle: movies.title,
        durationMinutes: movies.durationMinutes,
        ageRating: movies.ageRating,
      })
      .from(showtimes)
      .innerJoin(screens, eq(screens.id, showtimes.screenId))
      .innerJoin(cinemas, eq(cinemas.id, screens.cinemaId))
      .innerJoin(movies, eq(movies.id, showtimes.movieId))
      .where(and(...conditions))
      .orderBy(asc(showtimes.startTime))
      .limit(100);

    const movieIds = Array.from(new Set(rows.map((r) => r.showtime.movieId)));
    const showtimeIds = rows.map((r) => r.showtime.id);

    const [posterRows, seatRows] = await Promise.all([
      movieIds.length > 0
        ? db
            .select({
              movieId: movieMedia.movieId,
              url: movieMedia.url,
              isPrimary: movieMedia.isPrimary,
            })
            .from(movieMedia)
            .where(and(inArray(movieMedia.movieId, movieIds), eq(movieMedia.mediaType, 'POSTER')))
        : Promise.resolve([]),
      showtimeIds.length > 0
        ? db
            .select({
              showtimeId: showtimeSeats.showtimeId,
              status: showtimeSeats.status,
              total: sql<number>`count(*)::int`,
            })
            .from(showtimeSeats)
            .where(inArray(showtimeSeats.showtimeId, showtimeIds))
            .groupBy(showtimeSeats.showtimeId, showtimeSeats.status)
        : Promise.resolve([]),
    ]);

    const posterMap = new Map<string, string>();
    for (const p of posterRows) {
      if (!posterMap.has(p.movieId) || p.isPrimary) {
        posterMap.set(p.movieId, p.url);
      }
    }

    const seatCountsMap = new Map<
      string,
      { available: number; held: number; sold: number; total: number }
    >();
    for (const s of seatRows) {
      const current = seatCountsMap.get(s.showtimeId) ?? {
        available: 0,
        held: 0,
        sold: 0,
        total: 0,
      };
      const n = Number(s.total ?? 0);
      if (s.status === 'AVAILABLE') current.available += n;
      if (s.status === 'HELD') current.held += n;
      if (s.status === 'SOLD') current.sold += n;
      if (s.status !== 'UNAVAILABLE') current.total += n;
      seatCountsMap.set(s.showtimeId, current);
    }

    const searchTerm = query.search?.trim().toLowerCase();
    const mapped: PosShowtimeSummaryDto[] = rows
      .filter((r) => {
        if (query.date) {
          const localDate = utcToBranchLocalParts(
            r.showtime.startTime,
            branch.branchTimezone,
          ).localDate;
          if (localDate !== query.date) return false;
        }
        if (searchTerm) {
          const haystack = `${r.movieTitle} ${r.cinemaName} ${r.screenName}`.toLowerCase();
          if (!haystack.includes(searchTerm)) return false;
        }
        return true;
      })
      .map((r) => {
        const counts = seatCountsMap.get(r.showtime.id) ?? {
          available: 0,
          held: 0,
          sold: 0,
          total: 0,
        };
        return {
          id: r.showtime.id,
          branchId: branch.branchId,
          branchName: branch.branchName,
          branchCurrency: branch.branchCurrency,
          branchTimezone: branch.branchTimezone,
          cinemaId: r.cinemaId,
          cinemaName: r.cinemaName,
          screenId: r.showtime.screenId,
          screenName: r.screenName,
          screenType: r.screenType,
          movieId: r.showtime.movieId,
          movieTitle: r.movieTitle,
          posterUrl: posterMap.get(r.showtime.movieId) ?? null,
          durationMinutes: r.durationMinutes,
          ageRating: r.ageRating ?? null,
          startTime: r.showtime.startTime.toISOString(),
          endTime: r.showtime.endTime.toISOString(),
          basePrice: r.showtime.basePrice ?? '0.00',
          pricingCurrency: r.showtime.pricingCurrency || branch.branchCurrency,
          language: r.showtime.language,
          availableSeatCount: counts.available,
          heldSeatCount: counts.held,
          soldSeatCount: counts.sold,
          totalSeatCount: counts.total,
          status: r.showtime.status,
        };
      });

    return {
      branchId: branch.branchId,
      branchName: branch.branchName,
      branchCurrency: branch.branchCurrency,
      branchTimezone: branch.branchTimezone,
      showtimes: mapped,
    };
  }

  async quotePosSale(
    actor: AuthenticatedUserContext,
    dto: QuotePosSaleDto,
  ): Promise<PosSaleQuoteResponseDto> {
    const db = this.databaseService.getClient();

    return db.transaction(async (tx) => {
      const nowRes = await tx.execute<{ db_now: string | Date }>(sql`SELECT NOW() AS db_now`);
      const dbNow = nowRes.rows?.[0]?.db_now ? new Date(nowRes.rows[0].db_now) : new Date();

      const holdRows = await tx
        .select()
        .from(seatHolds)
        .where(
          sql`(${seatHolds.holdGroupId} = ${dto.holdGroupId} OR ${seatHolds.id} = ${dto.holdGroupId})`,
        )
        .orderBy(asc(seatHolds.seatId));

      if (holdRows.length === 0) {
        throw new NotFoundException({
          error: BookingErrorCode.HoldNotFound,
          message: 'Requested POS seat hold does not exist.',
        });
      }

      if (
        holdRows.some(
          (h) =>
            h.channel !== 'POS' || (h.heldByEmployeeId !== actor.id && h.actorUserId !== actor.id),
        )
      ) {
        throw new ForbiddenException({
          error: BookingErrorCode.HoldNotOwned,
          message: 'You are not authorized to quote another cashier hold.',
        });
      }

      if (holdRows.some((h) => h.showtimeId !== dto.showtimeId)) {
        throw new BadRequestException({
          error: BookingErrorCode.HoldNotFound,
          message: 'Requested hold does not match the target showtime.',
        });
      }

      if (
        holdRows.some((h) => h.status !== 'ACTIVE' || h.releasedAt !== null || h.expiresAt <= dbNow)
      ) {
        throw new ConflictException({
          error: BookingErrorCode.HoldExpired,
          message: 'POS seat hold has expired or was released.',
        });
      }

      const [stContext] = await tx
        .select({
          showtime: showtimes,
          branchCurrency: branches.currency,
          branchTimezone: branches.timezone,
        })
        .from(showtimes)
        .innerJoin(branches, eq(branches.id, showtimes.branchId))
        .where(eq(showtimes.id, dto.showtimeId))
        .limit(1);

      if (!stContext) {
        throw new NotFoundException({
          error: BookingErrorCode.ShowtimeNotBookable,
          message: 'Showtime was not found.',
        });
      }

      await this.posAccessService.verifyEmployeeAccessToTargetBranch(
        actor,
        stContext.showtime.branchId,
        tx,
      );

      const calculated = await this.pricingService.calculateWithinExecutor(tx, {
        branchId: stContext.showtime.branchId,
        branchTimezone: stContext.branchTimezone,
        branchCurrency: stContext.branchCurrency,
        movieId: stContext.showtime.movieId,
        showtimeId: stContext.showtime.id,
        screenId: stContext.showtime.screenId,
        showtimeStart: stContext.showtime.startTime,
        pricingCurrency: stContext.showtime.pricingCurrency,
        customerId: null,
        seatIds: holdRows.map((h) => h.seatId),
        promoCode: dto.promoCode,
        dbNow,
        lockDiscountRowForConsumption: false,
      });

      return {
        showtimeId: stContext.showtime.id,
        branchId: stContext.showtime.branchId,
        branchCurrency: stContext.branchCurrency,
        holdGroupId: holdRows[0]!.holdGroupId,
        holdExpiresAt: holdRows[0]!.expiresAt.toISOString(),
        breakdown: calculated.breakdown,
      };
    });
  }

  async createPosSale(
    actor: AuthenticatedUserContext,
    dto: CreatePosSaleDto,
    headerIdempotencyKey: string | undefined,
    meta?: { ipAddress?: string | null; userAgent?: string | null },
  ): Promise<PosCreateSaleResponseDto> {
    const db = this.databaseService.getClient();
    const idempotencyKey =
      headerIdempotencyKey?.trim() || dto.idempotencyKey?.trim() || randomUUID();

    if (dto.paymentMethod !== 'CASH') {
      const adapter = this.paymentProviderRegistry.getActiveConfiguredAdapterOrThrow();
      const supported = adapter.getSupportedMethods().some((m) => m.method === dto.paymentMethod);
      if (!supported) {
        throw new BadRequestException({
          error: BookingErrorCode.PaymentMethodUnsupported,
          message: `Payment method ${dto.paymentMethod} is not enabled on configured gateway ${adapter.providerCode}.`,
        });
      }
    }

    const payCfg = this.configService.getOrThrow<PaymentConfiguration>('payment');
    const pendingTtlMs = payCfg.pendingBookingTtlSeconds * 1000;

    const sideEffects: {
      soldEvent: {
        showtimeId: string;
        eventVersion: number;
        seats: PostCommitSeatChange[];
      } | null;
      issuedTickets: IssueTicketsWithinTxResult | null;
    } = { soldEvent: null, issuedTickets: null };

    const txOutcome = await db.transaction(async (tx) => {
      const nowRes = await tx.execute<{ db_now: string | Date }>(sql`SELECT NOW() AS db_now`);
      const dbNow = nowRes.rows?.[0]?.db_now ? new Date(nowRes.rows[0].db_now) : new Date();

      const idemResult = await this.idempotencyService.runWithinTransaction<{
        bookingId: string;
        cashSettled: boolean;
        amountTendered: string | null;
        changeGiven: string | null;
        branchId: string;
        shiftId: string;
      }>(tx, {
        actorUserId: actor.id,
        operation: 'POS_SALE_CREATE',
        idempotencyKey,
        payload: {
          holdGroupId: dto.holdGroupId,
          showtimeId: dto.showtimeId,
          terminalId: dto.terminalId,
          paymentMethod: dto.paymentMethod,
          amountTendered: dto.amountTendered ?? null,
          promoCode: dto.promoCode ?? null,
        },
        dbNow,
        execute: async () => {
          const holdRows = await tx
            .select()
            .from(seatHolds)
            .where(
              sql`(${seatHolds.holdGroupId} = ${dto.holdGroupId} OR ${seatHolds.id} = ${dto.holdGroupId})`,
            )
            .orderBy(asc(seatHolds.seatId))
            .for('update');

          if (holdRows.length === 0) {
            throw new NotFoundException({
              error: BookingErrorCode.HoldNotFound,
              message: 'Requested POS seat hold does not exist.',
            });
          }

          if (
            holdRows.some(
              (h) =>
                h.channel !== 'POS' ||
                (h.heldByEmployeeId !== actor.id && h.actorUserId !== actor.id),
            )
          ) {
            throw new ForbiddenException({
              error: BookingErrorCode.HoldNotOwned,
              message: 'You cannot complete a sale using another employee seat hold.',
            });
          }

          if (holdRows.some((h) => h.showtimeId !== dto.showtimeId)) {
            throw new BadRequestException({
              error: BookingErrorCode.HoldNotFound,
              message: 'Requested seat hold does not match the selected showtime.',
            });
          }

          if (holdRows.some((h) => h.bookingId || h.status === 'CONSUMED')) {
            throw new ConflictException({
              error: BookingErrorCode.HoldAlreadyConverted,
              message: 'A booking has already been created from this POS seat hold.',
            });
          }

          if (
            holdRows.some(
              (h) => h.status !== 'ACTIVE' || h.releasedAt !== null || h.expiresAt <= dbNow,
            )
          ) {
            throw new ConflictException({
              error: BookingErrorCode.HoldExpired,
              message: 'POS seat hold has expired or was released. Please re-select seats.',
            });
          }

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

          if (
            !stContext ||
            stContext.branchStatus !== 'ACTIVE' ||
            !['PUBLISHED', 'ACTIVE', 'SCHEDULED'].includes(stContext.showtime.status) ||
            !['PUBLISHED', 'NOW_SHOWING'].includes(stContext.movieStatus)
          ) {
            throw new BadRequestException({
              error: BookingErrorCode.ShowtimeNotBookable,
              message: 'This showtime is no longer available for counter sales.',
            });
          }

          await this.posAccessService.verifyEmployeeAccessToTargetBranch(
            actor,
            stContext.showtime.branchId,
            tx,
          );
          const terminal = await this.posAccessService.assertTerminalInBranch(
            tx,
            dto.terminalId,
            stContext.showtime.branchId,
            true,
          );
          const openShift = await this.posAccessService.getRequiredOpenShiftWithinTx(
            tx,
            actor.id,
            stContext.showtime.branchId,
            terminal.id,
          );

          const seatIds = holdRows.map((h) => h.seatId);
          const lockedSeats = await tx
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

          if (
            lockedSeats.length !== seatIds.length ||
            lockedSeats.some((s) => s.status !== 'HELD' || s.bookingId !== null)
          ) {
            throw new ConflictException({
              error: BookingErrorCode.HoldExpired,
              message: 'One or more held seats are no longer reserved exclusively for this sale.',
            });
          }

          const calculated = await this.pricingService.calculateWithinExecutor(tx, {
            branchId: stContext.showtime.branchId,
            branchTimezone: stContext.branchTimezone,
            branchCurrency: stContext.branchCurrency,
            movieId: stContext.showtime.movieId,
            showtimeId: stContext.showtime.id,
            screenId: stContext.showtime.screenId,
            showtimeStart: stContext.showtime.startTime,
            pricingCurrency: stContext.showtime.pricingCurrency,
            customerId: null,
            seatIds,
            promoCode: dto.promoCode,
            dbNow,
            lockDiscountRowForConsumption: true,
          });

          const totalMinor = parseDecimalToMinorUnits(calculated.breakdown.totalAmount);
          const isImmediateCashOrZero = dto.paymentMethod === 'CASH' || totalMinor === 0n;

          let amountTendered: string | null = null;
          let changeGiven: string | null = null;

          if (isImmediateCashOrZero) {
            if (totalMinor > 0n) {
              if (!dto.amountTendered) {
                throw new BadRequestException({
                  error: PosErrorCode.InsufficientCashTendered,
                  message: `Amount tendered is required for cash payments (due ${calculated.breakdown.currency} ${calculated.breakdown.totalAmount}).`,
                });
              }
              const settlement = calculateCashTenderSettlement(
                calculated.breakdown.totalAmount,
                dto.amountTendered,
              );
              if (!settlement.isSufficient) {
                throw new BadRequestException({
                  error: PosErrorCode.InsufficientCashTendered,
                  message: `Cash tendered (${dto.amountTendered}) is less than amount due (${calculated.breakdown.totalAmount}).`,
                });
              }
              amountTendered = settlement.amountTendered;
              changeGiven = settlement.changeGiven;
            } else {
              amountTendered = dto.amountTendered ?? '0.00';
              changeGiven = dto.amountTendered ?? '0.00';
            }
          }

          const [posterRow] = await tx
            .select({ url: movieMedia.url })
            .from(movieMedia)
            .where(
              and(
                eq(movieMedia.movieId, stContext.showtime.movieId),
                eq(movieMedia.mediaType, 'POSTER'),
              ),
            )
            .orderBy(desc(movieMedia.isPrimary))
            .limit(1);

          const cancellationPolicy = await this.bookingsService.resolveCancellationPolicy(
            tx,
            stContext.showtime.branchId,
          );

          const bookingReference = generateBookingReference();
          const receiptNumber = buildReceiptNumberFromBookingRef(bookingReference);
          const holdExpiresAt = holdRows.reduce(
            (minDate, h) => (h.expiresAt < minDate ? h.expiresAt : minDate),
            holdRows[0]!.expiresAt,
          );
          const pendingExpiresAt = new Date(
            Math.min(dbNow.getTime() + pendingTtlMs, holdExpiresAt.getTime()),
          );

          const [createdBooking] = await tx
            .insert(bookings)
            .values({
              bookingReference,
              receiptNumber,
              holdGroupId: holdRows[0]!.holdGroupId,
              customerId: null,
              soldByEmployeeId: actor.id,
              terminalId: terminal.id,
              cashierShiftId: openShift.id,
              posNotes: dto.posNotes?.trim() || null,
              branchId: stContext.showtime.branchId,
              showtimeId: stContext.showtime.id,
              channel: 'POS',
              status: isImmediateCashOrZero ? 'CONFIRMED' : 'PENDING',
              paymentStatusSnapshot: isImmediateCashOrZero ? 'PAID' : 'PENDING',
              subtotal: calculated.breakdown.seatSubtotal,
              discountAmount: calculated.breakdown.discountAmount,
              serviceFeeAmount: calculated.breakdown.serviceFeeAmount,
              taxAmount: calculated.breakdown.taxAmount,
              totalAmount: calculated.breakdown.totalAmount,
              currency: calculated.breakdown.currency,
              customerNameSnapshot: dto.customerName?.trim() || 'Walk-in Guest',
              customerEmailSnapshot: dto.customerEmail?.trim() || null,
              customerPhoneSnapshot: dto.customerPhone?.trim() || null,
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
              priceBreakdownSnapshot: calculated.breakdown as unknown as Record<string, unknown>,
              cancellationPolicySnapshot: cancellationPolicy as unknown as Record<string, unknown>,
              expiresAt: isImmediateCashOrZero ? null : pendingExpiresAt,
              confirmedAt: isImmediateCashOrZero ? dbNow : null,
            })
            .returning();

          await tx.insert(bookingSeats).values(
            calculated.pricedSeats.map((ps) => ({
              bookingId: createdBooking!.id,
              showtimeId: stContext.showtime.id,
              showtimeSeatId: ps.showtimeSeatId,
              seatId: ps.seatId,
              seatLabelSnapshot: ps.seatLabel,
              rowLabelSnapshot: ps.rowLabel,
              sectionNameSnapshot: ps.sectionName,
              categoryNameSnapshot: ps.categoryName,
              unitPriceSnapshot: ps.unitPrice,
              ticketPrice: ps.ticketPrice,
              currency: ps.currency,
            })),
          );

          if (calculated.discountRow) {
            await tx.insert(bookingDiscounts).values({
              bookingId: createdBooking!.id,
              discountId: calculated.discountRow.id,
              codeSnapshot: calculated.discountRow.code,
              discountAmount: calculated.breakdown.discountAmount,
              currency: calculated.breakdown.currency,
            });
            await tx
              .update(discounts)
              .set({ usageCount: sql`${discounts.usageCount} + 1` })
              .where(eq(discounts.id, calculated.discountRow.id));
          }

          await tx
            .update(seatHolds)
            .set({
              status: 'CONSUMED',
              bookingId: createdBooking!.id,
              releasedAt: dbNow,
            })
            .where(
              inArray(
                seatHolds.id,
                holdRows.map((h) => h.id),
              ),
            );

          if (isImmediateCashOrZero) {
            const soldSeats = await tx
              .update(showtimeSeats)
              .set({
                status: 'SOLD',
                bookingId: createdBooking!.id,
                version: sql`${showtimeSeats.version} + 1`,
              })
              .where(
                and(
                  eq(showtimeSeats.showtimeId, stContext.showtime.id),
                  inArray(showtimeSeats.seatId, seatIds),
                ),
              )
              .returning();

            const [bumped] = await tx
              .update(showtimes)
              .set({ inventoryVersion: sql`${showtimes.inventoryVersion} + 1` })
              .where(eq(showtimes.id, stContext.showtime.id))
              .returning({ inventoryVersion: showtimes.inventoryVersion });

            sideEffects.soldEvent = {
              showtimeId: stContext.showtime.id,
              eventVersion: bumped?.inventoryVersion ?? 1,
              seats: soldSeats.map((s) => ({
                seatId: s.seatId,
                seatLabel: s.seatLabelSnapshot ?? s.seatId,
                state: 'SOLD',
                expiresAt: null,
                seatVersion: s.version,
              })),
            };

            const cashTxnRef = `SCXPOSCASH-${randomBytes(5).toString('hex').toUpperCase()}`;
            const [createdPayment] = await tx
              .insert(payments)
              .values({
                bookingId: createdBooking!.id,
                cashierShiftId: openShift.id,
                terminalId: terminal.id,
                collectedByEmployeeId: actor.id,
                provider: 'pos_cash',
                paymentMethod: 'CASH',
                status: 'PAID',
                amount: calculated.breakdown.totalAmount,
                amountTendered,
                changeGiven,
                currency: calculated.breakdown.currency,
                providerReference: cashTxnRef,
                idempotencyKey: `pos-cash:${createdBooking!.id}`,
                paidAt: dbNow,
                verifiedAt: dbNow,
                verificationMetadata: {
                  channel: 'POS',
                  terminalCode: terminal.terminalCode,
                  cashierShiftId: openShift.id,
                },
              })
              .returning();

            await tx.insert(paymentTransactions).values({
              paymentId: createdPayment!.id,
              transactionReference: cashTxnRef,
              transactionType: 'CAPTURE',
              status: 'PAID',
              amount: calculated.breakdown.totalAmount,
              currency: calculated.breakdown.currency,
              providerResponseReference: receiptNumber,
              metadata: { amountTendered, changeGiven },
            });

            const nextCashSales = addMinorUnits(
              parseDecimalToMinorUnits(openShift.cashSalesTotal),
              totalMinor,
            );
            await tx
              .update(cashierShifts)
              .set({
                cashSalesTotal: formatMinorUnitsToDecimal(nextCashSales),
                transactionCount: openShift.transactionCount + 1,
              })
              .where(eq(cashierShifts.id, openShift.id));

            await tx.insert(bookingStatusHistory).values({
              bookingId: createdBooking!.id,
              fromStatus: null,
              toStatus: 'CONFIRMED',
              actorType: 'EMPLOYEE',
              changedByUserId: actor.id,
              reason: `Counter cash sale settled (${calculated.breakdown.currency} ${calculated.breakdown.totalAmount}, tendered ${amountTendered}, change ${changeGiven}).`,
              correlationId: receiptNumber,
            });

            sideEffects.issuedTickets =
              await this.ticketIssuanceService.issueTicketsForBookingWithinTx(
                tx,
                createdBooking!.id,
                {
                  actorType: 'EMPLOYEE',
                  actorUserId: actor.id,
                  correlationId: receiptNumber,
                },
              );

            if (sideEffects.soldEvent) {
              await this.seatRealtimeService.enqueueOutboxWithinTx(tx, {
                eventType: 'seat.sold',
                branchId: stContext.showtime.branchId,
                correlationId: receiptNumber,
                ...sideEffects.soldEvent,
              });
            }

            await this.realtimePublisher.enqueueOutboxWithinTx(tx, {
              eventType: 'booking.confirmed',
              aggregateType: 'BOOKING',
              aggregateId: createdBooking!.id,
              branchId: stContext.showtime.branchId,
              showtimeId: stContext.showtime.id,
              correlationId: receiptNumber,
              idempotencyKey: `booking.confirmed:${createdBooking!.id}`,
              targetRooms: [
                RealtimeRoomBuilder.booking(createdBooking!.id),
                RealtimeRoomBuilder.branch(stContext.showtime.branchId),
                RealtimeRoomBuilder.adminGlobal(),
              ],
              payload: {
                bookingId: createdBooking!.id,
                bookingReference: createdBooking!.bookingReference,
                status: 'CONFIRMED',
                channel: 'POS',
                totalAmount: calculated.breakdown.totalAmount,
                currency: calculated.breakdown.currency,
              },
            });

            if (sideEffects.issuedTickets && sideEffects.issuedTickets.newlyIssuedCount > 0) {
              await this.realtimePublisher.enqueueOutboxWithinTx(tx, {
                eventType: 'ticket.issued',
                aggregateType: 'TICKET',
                aggregateId: createdBooking!.id,
                branchId: stContext.showtime.branchId,
                showtimeId: stContext.showtime.id,
                correlationId: receiptNumber,
                idempotencyKey: `ticket.issued:${createdBooking!.id}`,
                targetRooms: [RealtimeRoomBuilder.booking(createdBooking!.id)],
                payload: {
                  bookingId: createdBooking!.id,
                  bookingReference: createdBooking!.bookingReference,
                  ticketCount: sideEffects.issuedTickets.ticketNumbers.length,
                  ticketNumbers: sideEffects.issuedTickets.ticketNumbers,
                },
              });
            }
          } else {
            await tx
              .update(showtimeSeats)
              .set({
                bookingId: createdBooking!.id,
                version: sql`${showtimeSeats.version} + 1`,
              })
              .where(
                and(
                  eq(showtimeSeats.showtimeId, stContext.showtime.id),
                  inArray(showtimeSeats.seatId, seatIds),
                ),
              );

            await tx.insert(bookingStatusHistory).values({
              bookingId: createdBooking!.id,
              fromStatus: null,
              toStatus: 'PENDING',
              actorType: 'EMPLOYEE',
              changedByUserId: actor.id,
              reason: `POS counter booking created awaiting ${dto.paymentMethod} settlement.`,
              correlationId: receiptNumber,
            });
          }

          await tx
            .update(posTerminals)
            .set({ lastHeartbeatAt: dbNow })
            .where(eq(posTerminals.id, terminal.id));

          return {
            statusCode: 201,
            result: {
              bookingId: createdBooking!.id,
              cashSettled: isImmediateCashOrZero,
              amountTendered,
              changeGiven,
              branchId: stContext.showtime.branchId,
              shiftId: openShift.id,
            },
          };
        },
      });

      return idemResult;
    });

    if (sideEffects.soldEvent) {
      this.seatRealtimeService.emitAfterCommit({
        eventType: 'seat.sold',
        ...sideEffects.soldEvent,
        outboxEnqueued: true,
      });
    } else if (txOutcome.result.cashSettled) {
      this.outboxProcessor.scheduleImmediateFlush();
    }

    if (sideEffects.issuedTickets && sideEffects.issuedTickets.newlyIssuedCount > 0) {
      await this.ticketNotificationService.notifyTicketLifecyclePostCommit({
        type: 'TICKET_ISSUED',
        bookingId: sideEffects.issuedTickets.bookingId,
        bookingReference: sideEffects.issuedTickets.bookingReference,
        customerId: sideEffects.issuedTickets.customerId,
        branchName: sideEffects.issuedTickets.branchName,
        movieTitle: sideEffects.issuedTickets.movieTitle,
        ticketNumbers: sideEffects.issuedTickets.ticketNumbers,
        showtimeStart: sideEffects.issuedTickets.showtimeStart,
      });
    }

    let gatewayUrl: string | null = null;
    let gatewaySessionKey: string | null = null;
    let paymentActionRequired = false;

    if (!txOutcome.result.cashSettled) {
      const initResult = await this.paymentService.initiatePayment(
        txOutcome.result.bookingId,
        {
          paymentMethod: dto.paymentMethod,
          customerOrigin: dto.customerOrigin,
        },
        actor,
        `pos-init:${idempotencyKey}`,
        meta,
        {
          cashierShiftId: txOutcome.result.shiftId,
          terminalId: dto.terminalId,
          collectedByEmployeeId: actor.id,
        },
      );
      paymentActionRequired = initResult.status !== 'PAID' && Boolean(initResult.redirectUrl);
      gatewayUrl = initResult.redirectUrl || null;
      gatewaySessionKey = initResult.providerReference || null;
    }

    if (!txOutcome.replayed) {
      await this.auditService.record({
        actorUserId: actor.id,
        branchId: txOutcome.result.branchId,
        action: 'POS_SALE_CREATED',
        resourceType: 'BOOKING',
        resourceId: txOutcome.result.bookingId,
        afterState: {
          paymentMethod: dto.paymentMethod,
          cashSettled: txOutcome.result.cashSettled,
          shiftId: txOutcome.result.shiftId,
        },
        ipAddress: meta?.ipAddress ?? undefined,
        userAgent: meta?.userAgent ?? undefined,
      });

      this.posRealtimeService.emitBranchEventAfterCommit(
        'pos.sale.created',
        txOutcome.result.branchId,
        {
          bookingId: txOutcome.result.bookingId,
          shiftId: txOutcome.result.shiftId,
          terminalId: dto.terminalId,
          summary: {
            paymentMethod: dto.paymentMethod,
            cashSettled: txOutcome.result.cashSettled,
          },
        },
      );
      this.posRealtimeService.emitBranchEventAfterCommit(
        'pos.shift.updated',
        txOutcome.result.branchId,
        {
          shiftId: txOutcome.result.shiftId,
        },
      );
    }

    this.catalogueCache.invalidatePrefix('pos:');
    this.catalogueCache.invalidatePrefix('admin:dashboard:');
    this.catalogueCache.invalidatePrefix('public:showtimes:');

    const [saleDetail, activeShiftState] = await Promise.all([
      this.bookingsService.loadBookingDetailWithinExecutor(db, txOutcome.result.bookingId),
      this.posShiftsService.getActiveShiftForActor(actor, txOutcome.result.branchId),
    ]);

    return {
      sale: saleDetail,
      receiptNumber:
        saleDetail.receiptNumber ?? buildReceiptNumberFromBookingRef(saleDetail.bookingReference),
      amountTendered: txOutcome.result.amountTendered,
      changeGiven: txOutcome.result.changeGiven,
      paymentActionRequired,
      gatewayUrl,
      gatewaySessionKey,
      activeShift: activeShiftState.shift,
    };
  }

  async verifyPosSalePayment(
    actor: AuthenticatedUserContext,
    bookingId: string,
    dto: Omit<VerifyPaymentReturnDto, 'bookingId'>,
    meta?: { ipAddress?: string | null; userAgent?: string | null },
  ) {
    const db = this.databaseService.getClient();
    const [booking] = await db.select().from(bookings).where(eq(bookings.id, bookingId)).limit(1);

    if (!booking) {
      throw new NotFoundException({
        error: BookingErrorCode.BookingNotFound,
        message: 'POS booking not found.',
      });
    }

    await this.posAccessService.verifyEmployeeAccessToTargetBranch(actor, booking.branchId);

    const verification = await this.paymentService.verifyBookingPayment(
      bookingId,
      dto,
      undefined,
      meta,
    );

    if (verification.verified) {
      this.posRealtimeService.emitBranchEventAfterCommit('pos.sale.created', booking.branchId, {
        bookingId,
        shiftId: booking.cashierShiftId,
      });
      if (booking.cashierShiftId) {
        this.posRealtimeService.emitBranchEventAfterCommit('pos.shift.updated', booking.branchId, {
          shiftId: booking.cashierShiftId,
        });
      }
    }

    const saleDetail = await this.bookingsService.loadBookingDetailWithinExecutor(db, bookingId);
    return {
      verification,
      sale: saleDetail,
    };
  }

  async listSales(
    actor: AuthenticatedUserContext,
    query: ListPosSalesQueryDto,
  ): Promise<PaginatedResponse<PosSaleSummaryDto>> {
    const branch = await this.posAccessService.resolveEmployeeBranchContext(actor, query.branchId);
    const db = this.databaseService.getClient();
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const offset = (page - 1) * limit;

    const conditions = [eq(bookings.branchId, branch.branchId)];
    if (query.channel) {
      conditions.push(eq(bookings.channel, query.channel));
    }
    if (query.status) {
      conditions.push(eq(bookings.status, query.status));
    }
    if (query.fromDate) {
      conditions.push(gte(bookings.createdAt, new Date(`${query.fromDate}T00:00:00.000Z`)));
    }
    if (query.toDate) {
      conditions.push(lte(bookings.createdAt, new Date(`${query.toDate}T23:59:59.999Z`)));
    }
    if (query.search?.trim()) {
      const q = `%${query.search.trim()}%`;
      const searchCond = or(
        ilike(bookings.bookingReference, q),
        ilike(bookings.receiptNumber, q),
        ilike(bookings.customerNameSnapshot, q),
        ilike(bookings.customerPhoneSnapshot, q),
        ilike(bookings.movieTitleSnapshot, q),
      );
      if (searchCond) conditions.push(searchCond);
    }

    if (query.paymentMethod) {
      const matchingBookingRows = await db
        .selectDistinct({ bookingId: payments.bookingId })
        .from(payments)
        .where(eq(payments.paymentMethod, query.paymentMethod));
      const matchedIds = matchingBookingRows.map((m) => m.bookingId);
      if (matchedIds.length === 0) {
        return {
          items: [],
          meta: { page, limit, totalItems: 0, totalPages: 1 },
        };
      }
      conditions.push(inArray(bookings.id, matchedIds));
    }

    const whereExpr = and(...conditions);
    const [totalRow] = await db
      .select({ total: sql<number>`count(*)::int` })
      .from(bookings)
      .where(whereExpr);

    const rows = await db
      .select()
      .from(bookings)
      .where(whereExpr)
      .orderBy(desc(bookings.createdAt))
      .limit(limit)
      .offset(offset);

    const items = await this.hydratePosSales(rows);
    const total = Number(totalRow?.total ?? 0);

    return {
      items,
      meta: {
        page,
        limit,
        totalItems: total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
  }

  async getSaleDetail(
    actor: AuthenticatedUserContext,
    bookingId: string,
  ): Promise<BookingDetailDto> {
    const db = this.databaseService.getClient();
    const [booking] = await db
      .select({ id: bookings.id, branchId: bookings.branchId })
      .from(bookings)
      .where(eq(bookings.id, bookingId))
      .limit(1);

    if (!booking) {
      throw new NotFoundException({
        error: BookingErrorCode.BookingNotFound,
        message: 'POS booking not found.',
      });
    }

    await this.posAccessService.verifyEmployeeAccessToTargetBranch(actor, booking.branchId);
    return this.bookingsService.loadBookingDetailWithinExecutor(db, bookingId);
  }

  async cancelPendingSale(
    actor: AuthenticatedUserContext,
    bookingId: string,
    reason?: string,
    meta?: { ipAddress?: string | null; userAgent?: string | null },
  ): Promise<BookingDetailDto> {
    const db = this.databaseService.getClient();
    const [booking] = await db
      .select({ id: bookings.id, branchId: bookings.branchId })
      .from(bookings)
      .where(eq(bookings.id, bookingId))
      .limit(1);

    if (!booking) {
      throw new NotFoundException({
        error: BookingErrorCode.BookingNotFound,
        message: 'POS booking not found.',
      });
    }

    await this.posAccessService.verifyEmployeeAccessToTargetBranch(actor, booking.branchId);

    const detail = await this.bookingsService.cancelUnpaidBooking(bookingId, actor, reason, meta, {
      skipOwnershipCheck: true,
      actorType: 'EMPLOYEE',
    });

    this.posRealtimeService.emitBranchEventAfterCommit('pos.sale.cancelled', booking.branchId, {
      bookingId,
    });

    return detail;
  }

  async refundSale(
    actor: AuthenticatedUserContext,
    bookingId: string,
    dto: RequestRefundDto,
    headerIdempotencyKey: string | undefined,
    meta?: { ipAddress?: string | null; userAgent?: string | null },
  ) {
    const db = this.databaseService.getClient();
    const [booking] = await db.select().from(bookings).where(eq(bookings.id, bookingId)).limit(1);

    if (!booking) {
      throw new NotFoundException({
        error: BookingErrorCode.BookingNotFound,
        message: 'POS booking not found.',
      });
    }

    await this.posAccessService.verifyEmployeeAccessToTargetBranch(actor, booking.branchId);

    const [paidPayment] = await db
      .select()
      .from(payments)
      .where(
        and(
          eq(payments.bookingId, booking.id),
          inArray(payments.status, ['PAID', 'PARTIALLY_REFUNDED']),
        ),
      )
      .orderBy(desc(payments.createdAt))
      .limit(1);

    let activeCashierShiftId: string | null = null;
    if (paidPayment?.paymentMethod === 'CASH') {
      const activeShiftState = await this.posShiftsService.getActiveShiftForActor(
        actor,
        booking.branchId,
      );
      if (activeShiftState.shift) {
        activeCashierShiftId = activeShiftState.shift.id;
      } else if (paidPayment.cashierShiftId) {
        activeCashierShiftId = paidPayment.cashierShiftId;
      }
    }

    const refundRecord = await this.paymentService.requestRefund(
      bookingId,
      dto,
      actor,
      headerIdempotencyKey,
      meta,
      {
        isBranchPosStaff: true,
        activeCashierShiftId,
      },
    );

    this.posRealtimeService.emitBranchEventAfterCommit('pos.sale.refunded', booking.branchId, {
      bookingId,
      shiftId: activeCashierShiftId,
      summary: { refundId: refundRecord.id, status: refundRecord.status },
    });
    if (activeCashierShiftId) {
      this.posRealtimeService.emitBranchEventAfterCommit('pos.shift.updated', booking.branchId, {
        shiftId: activeCashierShiftId,
      });
    }

    return refundRecord;
  }

  async getDashboardSummary(
    actor: AuthenticatedUserContext,
    requestedBranchId?: string,
  ): Promise<PosDashboardSummaryDto> {
    const branch = await this.posAccessService.resolveEmployeeBranchContext(
      actor,
      requestedBranchId,
    );
    const db = this.databaseService.getClient();

    const todayStr = utcToBranchLocalParts(new Date(), branch.branchTimezone).localDate;
    const startOfDay = new Date(`${todayStr}T00:00:00.000Z`);

    const [activeShiftState, openShiftsRows, showtimesState, todayBookings, recentSalesPage] =
      await Promise.all([
        this.posShiftsService.getActiveShiftForActor(actor, branch.branchId),
        db
          .select({ total: sql<number>`count(*)::int` })
          .from(cashierShifts)
          .where(
            and(eq(cashierShifts.branchId, branch.branchId), eq(cashierShifts.status, 'OPEN')),
          ),
        this.listBranchShowtimes(actor, { branchId: branch.branchId }),
        db
          .select()
          .from(bookings)
          .where(
            and(
              eq(bookings.branchId, branch.branchId),
              gte(bookings.createdAt, startOfDay),
              inArray(bookings.status, ['CONFIRMED', 'PARTIALLY_REFUNDED', 'REFUNDED']),
            ),
          ),
        this.listSales(actor, { branchId: branch.branchId, page: 1, limit: 8 }),
      ]);

    const todayBookingIds = todayBookings.map((b) => b.id);
    const [todayPaymentRows, todaySeatCounts] = await Promise.all([
      todayBookingIds.length > 0
        ? db
            .select()
            .from(payments)
            .where(
              and(
                inArray(payments.bookingId, todayBookingIds),
                inArray(payments.status, ['PAID', 'PARTIALLY_REFUNDED', 'REFUNDED']),
              ),
            )
        : Promise.resolve([]),
      todayBookingIds.length > 0
        ? db
            .select({ total: sql<number>`count(*)::int` })
            .from(bookingSeats)
            .where(inArray(bookingSeats.bookingId, todayBookingIds))
        : Promise.resolve([]),
    ]);

    let grossMinor = 0n;
    let cashMinor = 0n;
    let cardMinor = 0n;
    let mobileMinor = 0n;
    let otherMinor = 0n;

    for (const p of todayPaymentRows) {
      const m = parseDecimalToMinorUnits(p.amount);
      grossMinor = addMinorUnits(grossMinor, m);
      if (p.paymentMethod === 'CASH') cashMinor = addMinorUnits(cashMinor, m);
      else if (p.paymentMethod === 'CARD') cardMinor = addMinorUnits(cardMinor, m);
      else if (p.paymentMethod === 'BKASH' || p.paymentMethod === 'NAGAD')
        mobileMinor = addMinorUnits(mobileMinor, m);
      else otherMinor = addMinorUnits(otherMinor, m);
    }

    const refundsMinor = todayBookings
      .filter((b) => b.status === 'REFUNDED')
      .reduce((acc, b) => addMinorUnits(acc, parseDecimalToMinorUnits(b.totalAmount)), 0n);

    return {
      branchId: branch.branchId,
      branchName: branch.branchName,
      branchCode: branch.branchCode,
      branchCurrency: branch.branchCurrency,
      branchTimezone: branch.branchTimezone,
      dateLabel: todayStr,
      todayGrossSales: formatMinorUnitsToDecimal(grossMinor),
      todayCashSales: formatMinorUnitsToDecimal(cashMinor),
      todayCardSales: formatMinorUnitsToDecimal(cardMinor),
      todayMobileSales: formatMinorUnitsToDecimal(mobileMinor),
      todayOtherSales: formatMinorUnitsToDecimal(otherMinor),
      todayRefundsTotal: formatMinorUnitsToDecimal(refundsMinor),
      todayNetSales: formatMinorUnitsToDecimal(subtractMinorUnits(grossMinor, refundsMinor)),
      todayTransactions: todayPaymentRows.length,
      todayTicketsSold: Number(todaySeatCounts[0]?.total ?? 0),
      activeShift: activeShiftState.shift,
      openShiftsCount: Number(openShiftsRows[0]?.total ?? 0),
      upcomingShowtimes: showtimesState.showtimes.slice(0, 8),
      recentSales: recentSalesPage.items,
    };
  }

  private async hydratePosSales(
    rows: Array<typeof bookings.$inferSelect>,
  ): Promise<PosSaleSummaryDto[]> {
    if (rows.length === 0) return [];
    const db = this.databaseService.getClient();
    const bookingIds = rows.map((r) => r.id);
    const terminalIds = Array.from(
      new Set(rows.map((r) => r.terminalId).filter((id): id is string => Boolean(id))),
    );
    const employeeIds = Array.from(
      new Set(rows.map((r) => r.soldByEmployeeId).filter((id): id is string => Boolean(id))),
    );

    const [seatRows, paymentRows, terminalRows, userRows] = await Promise.all([
      db.select().from(bookingSeats).where(inArray(bookingSeats.bookingId, bookingIds)),
      db
        .select()
        .from(payments)
        .where(inArray(payments.bookingId, bookingIds))
        .orderBy(desc(payments.createdAt)),
      terminalIds.length > 0
        ? db.select().from(posTerminals).where(inArray(posTerminals.id, terminalIds))
        : Promise.resolve([]),
      employeeIds.length > 0
        ? db
            .select({
              id: users.id,
              email: users.email,
              displayName: userProfiles.displayName,
              firstName: userProfiles.firstName,
              lastName: userProfiles.lastName,
            })
            .from(users)
            .leftJoin(userProfiles, eq(userProfiles.userId, users.id))
            .where(inArray(users.id, employeeIds))
        : Promise.resolve([]),
    ]);

    const seatMap = new Map<string, string[]>();
    for (const s of seatRows) {
      const list = seatMap.get(s.bookingId) ?? [];
      list.push(s.seatLabelSnapshot);
      seatMap.set(s.bookingId, list);
    }

    const latestPayMap = new Map<string, typeof payments.$inferSelect>();
    for (const p of paymentRows) {
      if (!latestPayMap.has(p.bookingId)) latestPayMap.set(p.bookingId, p);
    }

    const termMap = new Map(terminalRows.map((t) => [t.id, t]));
    const userMap = new Map(userRows.map((u) => [u.id, u]));

    return rows.map((b) => {
      const labels = seatMap.get(b.id) ?? [];
      const pay = latestPayMap.get(b.id);
      const term = b.terminalId ? termMap.get(b.terminalId) : undefined;
      const emp = b.soldByEmployeeId ? userMap.get(b.soldByEmployeeId) : undefined;
      const empName = emp
        ? emp.displayName || `${emp.firstName ?? ''} ${emp.lastName ?? ''}`.trim() || emp.email
        : null;

      return {
        bookingId: b.id,
        bookingReference: b.bookingReference,
        receiptNumber: b.receiptNumber ?? null,
        status: b.status as BookingStatusValue,
        paymentStatus: b.paymentStatusSnapshot as PaymentStatusValue,
        paymentMethod: (pay?.paymentMethod as PaymentMethodValue) ?? null,
        amountPaid: b.totalAmount,
        amountTendered: pay?.amountTendered ?? null,
        changeGiven: pay?.changeGiven ?? null,
        currency: b.currency,
        seatCount: labels.length,
        seatLabels: labels,
        movieTitle: b.movieTitleSnapshot ?? null,
        cinemaName: b.cinemaNameSnapshot ?? null,
        screenName: b.screenNameSnapshot ?? null,
        showtimeStart: b.showtimeStartSnapshot ? b.showtimeStartSnapshot.toISOString() : null,
        customerName: b.customerNameSnapshot ?? null,
        customerPhone: b.customerPhoneSnapshot ?? null,
        cashierName: empName,
        terminalCode: term?.terminalCode ?? null,
        cashierShiftId: b.cashierShiftId ?? null,
        createdAt: b.createdAt.toISOString(),
        confirmedAt: b.confirmedAt ? b.confirmedAt.toISOString() : null,
      };
    });
  }
}
