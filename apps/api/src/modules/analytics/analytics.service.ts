import { Injectable } from '@nestjs/common';
import {
  and,
  bookings,
  bookingSeats,
  branches,
  cashierShifts,
  cashReconciliations,
  cinemas,
  desc,
  eq,
  gte,
  inArray,
  lt,
  movies,
  payments,
  refunds,
  screenLayoutVersions,
  screens,
  seatHolds,
  showtimes,
  showtimeSeats,
  sql,
  tickets,
  ticketScanLogs,
  userProfiles,
  users,
} from '@scenovix/database';
import {
  type AnalyticsFilterQueryDto,
  type AnalyticsOverviewDto,
  type BookingFunnelAnalyticsDto,
  type BranchComparisonItemDto,
  type CashierPerformanceItemDto,
  type CheckInAnalyticsDto,
  type CurrencyRevenueTotalsDto,
  formatMinorUnitsToDecimal,
  type MoviePerformanceItemDto,
  parseDecimalToMinorUnits,
  type PaymentMethodAnalyticsItemDto,
  type RefundAnalyticsDto,
  type RevenueAnalyticsDto,
  type ShowtimeOccupancyItemDto,
} from '@scenovix/shared';

import { DatabaseService } from '../../database/database.service';
import {
  computeGrowthCountPct,
  computeGrowthPercentageMinor,
  getBucketDateKey,
  resolveAnalyticsDateWindow,
  type ResolvedAnalyticsWindow,
  safePercentage,
} from './analytics-math.utils';

export interface AnalyticsExecutionContext {
  scope: 'GLOBAL' | 'BRANCH';
  branchId: string | null;
  branchName: string | null;
  branchTimezone: string | null;
  query: AnalyticsFilterQueryDto;
}

const SETTLED_BOOKING_STATUSES = ['CONFIRMED', 'PARTIALLY_REFUNDED', 'REFUNDED'] as const;
const PAID_PAYMENT_STATUSES = ['PAID', 'PARTIALLY_REFUNDED', 'REFUNDED'] as const;

interface CurrencyAccumulator {
  grossMinor: bigint;
  subtotalMinor: bigint;
  discountMinor: bigint;
  serviceFeeMinor: bigint;
  taxMinor: bigint;
  settledRefundMinor: bigint;
  pendingRefundMinor: bigint;
  onlineMinor: bigint;
  posMinor: bigint;
  settledBookings: number;
  ticketsSold: number;
  previousGrossMinor: bigint;
  previousRefundMinor: bigint;
}

function emptyCurrencyAcc(): CurrencyAccumulator {
  return {
    grossMinor: 0n,
    subtotalMinor: 0n,
    discountMinor: 0n,
    serviceFeeMinor: 0n,
    taxMinor: 0n,
    settledRefundMinor: 0n,
    pendingRefundMinor: 0n,
    onlineMinor: 0n,
    posMinor: 0n,
    settledBookings: 0,
    ticketsSold: 0,
    previousGrossMinor: 0n,
    previousRefundMinor: 0n,
  };
}

@Injectable()
export class AnalyticsService {
  constructor(private readonly databaseService: DatabaseService) {}

  resolveWindow(ctx: AnalyticsExecutionContext): ResolvedAnalyticsWindow {
    return resolveAnalyticsDateWindow({
      preset: ctx.query.preset,
      fromDate: ctx.query.fromDate,
      toDate: ctx.query.toDate,
      timezone: ctx.branchTimezone ?? ctx.query.timezone ?? 'UTC',
    });
  }

  private async resolveEffectiveShowtimeIds(
    ctx: AnalyticsExecutionContext,
  ): Promise<string[] | null> {
    if (!ctx.query.cinemaId) {
      return null;
    }
    const db = this.databaseService.getClient();
    const effectiveBranchId = ctx.scope === 'BRANCH' ? ctx.branchId : (ctx.query.branchId ?? null);
    const rows = await db
      .select({ id: showtimes.id })
      .from(showtimes)
      .innerJoin(screens, eq(screens.id, showtimes.screenId))
      .where(
        and(
          eq(screens.cinemaId, ctx.query.cinemaId),
          ...(effectiveBranchId ? [eq(showtimes.branchId, effectiveBranchId)] : []),
        ),
      );
    return rows.map((r) => r.id);
  }

  private async queryBookingsInRange(
    ctx: AnalyticsExecutionContext,
    startUtc: Date,
    endExclusiveUtc: Date,
    cinemaShowtimeIds: string[] | null,
    settledOnly: boolean,
  ) {
    if (cinemaShowtimeIds !== null && cinemaShowtimeIds.length === 0) {
      return [];
    }
    const db = this.databaseService.getClient();
    const effectiveBranchId = ctx.scope === 'BRANCH' ? ctx.branchId : (ctx.query.branchId ?? null);
    const conditions = [gte(bookings.createdAt, startUtc), lt(bookings.createdAt, endExclusiveUtc)];

    if (settledOnly) {
      conditions.push(inArray(bookings.status, [...SETTLED_BOOKING_STATUSES]));
    }
    if (effectiveBranchId) {
      conditions.push(eq(bookings.branchId, effectiveBranchId));
    }
    if (ctx.query.movieId) {
      conditions.push(eq(bookings.movieIdSnapshot, ctx.query.movieId));
    }
    if (ctx.query.channel && ctx.query.channel !== 'ALL') {
      conditions.push(eq(bookings.channel, ctx.query.channel));
    }
    if (ctx.query.currency) {
      conditions.push(eq(bookings.currency, ctx.query.currency.toUpperCase()));
    }
    if (cinemaShowtimeIds !== null) {
      conditions.push(inArray(bookings.showtimeId, cinemaShowtimeIds));
    }

    return db
      .select()
      .from(bookings)
      .where(and(...conditions))
      .orderBy(desc(bookings.createdAt));
  }

  private async loadSeatCountsByBookingIds(bookingIds: string[]): Promise<Map<string, number>> {
    if (bookingIds.length === 0) {
      return new Map();
    }
    const db = this.databaseService.getClient();
    const rows = await db
      .select({
        bookingId: bookingSeats.bookingId,
        seatCount: sql<number>`count(*)::int`,
      })
      .from(bookingSeats)
      .where(inArray(bookingSeats.bookingId, bookingIds))
      .groupBy(bookingSeats.bookingId);
    return new Map(rows.map((r) => [r.bookingId, Number(r.seatCount ?? 0)]));
  }

  private async queryRefundsInRange(
    ctx: AnalyticsExecutionContext,
    startUtc: Date,
    endExclusiveUtc: Date,
    cinemaShowtimeIds: string[] | null,
  ) {
    if (cinemaShowtimeIds !== null && cinemaShowtimeIds.length === 0) {
      return [];
    }
    const db = this.databaseService.getClient();
    const effectiveBranchId = ctx.scope === 'BRANCH' ? ctx.branchId : (ctx.query.branchId ?? null);

    const conditions = [gte(refunds.createdAt, startUtc), lt(refunds.createdAt, endExclusiveUtc)];
    if (effectiveBranchId) {
      conditions.push(eq(bookings.branchId, effectiveBranchId));
    }
    if (ctx.query.movieId) {
      conditions.push(eq(bookings.movieIdSnapshot, ctx.query.movieId));
    }
    if (ctx.query.channel && ctx.query.channel !== 'ALL') {
      conditions.push(eq(bookings.channel, ctx.query.channel));
    }
    if (ctx.query.currency) {
      conditions.push(eq(refunds.currency, ctx.query.currency.toUpperCase()));
    }
    if (cinemaShowtimeIds !== null) {
      conditions.push(inArray(bookings.showtimeId, cinemaShowtimeIds));
    }

    return db
      .select({
        refund: refunds,
        bookingReference: bookings.bookingReference,
        bookingStatus: bookings.status,
        bookingChannel: bookings.channel,
        branchId: bookings.branchId,
        movieId: bookings.movieIdSnapshot,
        branchName: branches.name,
      })
      .from(refunds)
      .innerJoin(bookings, eq(bookings.id, refunds.bookingId))
      .innerJoin(branches, eq(branches.id, bookings.branchId))
      .where(and(...conditions))
      .orderBy(desc(refunds.createdAt));
  }

  async getOverviewAnalytics(ctx: AnalyticsExecutionContext): Promise<AnalyticsOverviewDto> {
    const window = this.resolveWindow(ctx);
    const cinemaShowtimeIds = await this.resolveEffectiveShowtimeIds(ctx);
    const db = this.databaseService.getClient();
    const effectiveBranchId = ctx.scope === 'BRANCH' ? ctx.branchId : (ctx.query.branchId ?? null);

    const [
      currentBookings,
      previousBookings,
      currentRefunds,
      previousRefunds,
      showtimeOccupancy,
      checkInSummary,
      paymentRows,
      shiftRows,
    ] = await Promise.all([
      this.queryBookingsInRange(
        ctx,
        window.startUtc,
        window.endExclusiveUtc,
        cinemaShowtimeIds,
        true,
      ),
      this.queryBookingsInRange(
        ctx,
        window.previousStartUtc,
        window.previousEndExclusiveUtc,
        cinemaShowtimeIds,
        true,
      ),
      this.queryRefundsInRange(ctx, window.startUtc, window.endExclusiveUtc, cinemaShowtimeIds),
      this.queryRefundsInRange(
        ctx,
        window.previousStartUtc,
        window.previousEndExclusiveUtc,
        cinemaShowtimeIds,
      ),
      this.getShowtimeOccupancy(ctx),
      this.getCheckInAnalytics(ctx),
      this.getPaymentAnalytics(ctx),
      db
        .select({
          shift: cashierShifts,
          diff: cashReconciliations.difference,
          recStatus: cashReconciliations.status,
        })
        .from(cashierShifts)
        .leftJoin(cashReconciliations, eq(cashReconciliations.shiftId, cashierShifts.id))
        .where(
          and(
            gte(cashierShifts.openedAt, window.startUtc),
            lt(cashierShifts.openedAt, window.endExclusiveUtc),
            ...(effectiveBranchId ? [eq(cashierShifts.branchId, effectiveBranchId)] : []),
          ),
        ),
    ]);

    const [currentSeatMap, previousSeatMap] = await Promise.all([
      this.loadSeatCountsByBookingIds(currentBookings.map((b) => b.id)),
      this.loadSeatCountsByBookingIds(previousBookings.map((b) => b.id)),
    ]);

    const currencyMap = new Map<string, CurrencyAccumulator>();
    const ensureCurrency = (code: string) => {
      let entry = currencyMap.get(code);
      if (!entry) {
        entry = emptyCurrencyAcc();
        currencyMap.set(code, entry);
      }
      return entry;
    };

    let onlineTicketsSold = 0;
    let posTicketsSold = 0;

    for (const b of currentBookings) {
      const acc = ensureCurrency(b.currency);
      const total = parseDecimalToMinorUnits(b.totalAmount);
      const seatsCount = currentSeatMap.get(b.id) ?? 0;
      acc.grossMinor += total;
      acc.subtotalMinor += parseDecimalToMinorUnits(b.subtotal);
      acc.discountMinor += parseDecimalToMinorUnits(b.discountAmount);
      acc.serviceFeeMinor += parseDecimalToMinorUnits(b.serviceFeeAmount);
      acc.taxMinor += parseDecimalToMinorUnits(b.taxAmount);
      acc.settledBookings += 1;
      acc.ticketsSold += seatsCount;

      if (b.channel === 'ONLINE') {
        acc.onlineMinor += total;
        onlineTicketsSold += seatsCount;
      } else {
        acc.posMinor += total;
        posTicketsSold += seatsCount;
      }
    }

    for (const b of previousBookings) {
      const acc = ensureCurrency(b.currency);
      acc.previousGrossMinor += parseDecimalToMinorUnits(b.totalAmount);
    }

    let settledRefundCount = 0;
    for (const r of currentRefunds) {
      const acc = ensureCurrency(r.refund.currency);
      const amt = parseDecimalToMinorUnits(r.refund.amount);
      if (r.refund.status === 'SUCCEEDED') {
        acc.settledRefundMinor += amt;
        settledRefundCount += 1;
      } else if (r.refund.status === 'PENDING' || r.refund.status === 'PROCESSING') {
        acc.pendingRefundMinor += amt;
      }
    }

    for (const r of previousRefunds) {
      if (r.refund.status === 'SUCCEEDED') {
        const acc = ensureCurrency(r.refund.currency);
        acc.previousRefundMinor += parseDecimalToMinorUnits(r.refund.amount);
      }
    }

    const totalsByCurrency: CurrencyRevenueTotalsDto[] = Array.from(currencyMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([currency, acc]) => {
        const netMinor = acc.grossMinor - acc.settledRefundMinor;
        const prevNetMinor = acc.previousGrossMinor - acc.previousRefundMinor;
        const aovMinor =
          acc.settledBookings > 0 ? acc.grossMinor / BigInt(acc.settledBookings) : 0n;
        return {
          currency,
          grossRevenue: formatMinorUnitsToDecimal(acc.grossMinor),
          subtotalRevenue: formatMinorUnitsToDecimal(acc.subtotalMinor),
          discountTotal: formatMinorUnitsToDecimal(acc.discountMinor),
          serviceFeeTotal: formatMinorUnitsToDecimal(acc.serviceFeeMinor),
          taxTotal: formatMinorUnitsToDecimal(acc.taxMinor),
          settledRefundsAmount: formatMinorUnitsToDecimal(acc.settledRefundMinor),
          pendingRefundsAmount: formatMinorUnitsToDecimal(acc.pendingRefundMinor),
          netRevenue: formatMinorUnitsToDecimal(netMinor),
          onlineRevenue: formatMinorUnitsToDecimal(acc.onlineMinor),
          posRevenue: formatMinorUnitsToDecimal(acc.posMinor),
          averageOrderValue: formatMinorUnitsToDecimal(aovMinor),
          settledBookings: acc.settledBookings,
          ticketsSold: acc.ticketsSold,
          previousNetRevenue: formatMinorUnitsToDecimal(prevNetMinor),
          netRevenueGrowthPct: computeGrowthPercentageMinor(netMinor, prevNetMinor),
        };
      });

    const totalTicketsSold = onlineTicketsSold + posTicketsSold;
    const prevTicketsSold = previousBookings.reduce(
      (sum, b) => sum + (previousSeatMap.get(b.id) ?? 0),
      0,
    );

    const totalCapacity = showtimeOccupancy.reduce((sum, s) => sum + s.sellableCapacity, 0);
    const totalOccupied = showtimeOccupancy.reduce((sum, s) => sum + s.soldSeats, 0);

    const totalPaymentAttempts = paymentRows.reduce(
      (sum, p) => sum + p.succeededCount + p.failedCount,
      0,
    );
    const totalPaymentSucceeded = paymentRows.reduce((sum, p) => sum + p.succeededCount, 0);

    const varianceByCurrency = new Map<string, bigint>();
    let cashVarianceCount = 0;
    let activeShiftCount = 0;
    for (const s of shiftRows) {
      if (s.shift.status === 'OPEN') {
        activeShiftCount += 1;
      }
      if (s.diff !== null && s.diff !== undefined) {
        const dMinor = parseDecimalToMinorUnits(s.diff);
        if (dMinor !== 0n) {
          cashVarianceCount += 1;
        }
        varianceByCurrency.set(
          s.shift.currency,
          (varianceByCurrency.get(s.shift.currency) ?? 0n) + dMinor,
        );
      }
    }

    return {
      scope: ctx.scope,
      fromDate: window.fromDate,
      toDate: window.toDate,
      previousFromDate: window.previousFromDate,
      previousToDate: window.previousToDate,
      timezone: window.timezone,
      branchId: effectiveBranchId,
      branchName: ctx.branchName,
      totalsByCurrency,
      kpis: {
        totalSettledBookings: currentBookings.length,
        totalTicketsSold,
        onlineTicketsSold,
        posTicketsSold,
        onlineSharePct: safePercentage(onlineTicketsSold, totalTicketsSold),
        posSharePct: safePercentage(posTicketsSold, totalTicketsSold),
        averageOccupancyRatePct: safePercentage(totalOccupied, totalCapacity),
        checkInRatePct: checkInSummary.checkInRatePct,
        paymentSuccessRatePct: safePercentage(totalPaymentSucceeded, totalPaymentAttempts),
        refundCount: settledRefundCount,
        activeShiftCount,
        cashVarianceCount,
        cashVarianceTotalByCurrency: Array.from(varianceByCurrency.entries()).map(
          ([currency, minor]) => ({
            currency,
            netVariance: formatMinorUnitsToDecimal(minor),
          }),
        ),
        previousPeriod: {
          totalSettledBookings: previousBookings.length,
          totalTicketsSold: prevTicketsSold,
          bookingGrowthPct: computeGrowthCountPct(currentBookings.length, previousBookings.length),
          ticketsGrowthPct: computeGrowthCountPct(totalTicketsSold, prevTicketsSold),
        },
      },
    };
  }

  async getRevenueAnalytics(ctx: AnalyticsExecutionContext): Promise<RevenueAnalyticsDto> {
    const window = this.resolveWindow(ctx);
    const granularity = ctx.query.granularity ?? 'day';
    const cinemaShowtimeIds = await this.resolveEffectiveShowtimeIds(ctx);

    const [overview, settledBookings, settledRefunds, byPaymentMethod, byBranch] =
      await Promise.all([
        this.getOverviewAnalytics(ctx),
        this.queryBookingsInRange(
          ctx,
          window.startUtc,
          window.endExclusiveUtc,
          cinemaShowtimeIds,
          true,
        ),
        this.queryRefundsInRange(ctx, window.startUtc, window.endExclusiveUtc, cinemaShowtimeIds),
        this.getPaymentAnalytics(ctx),
        ctx.scope === 'GLOBAL' ? this.getBranchComparisons(ctx) : Promise.resolve([]),
      ]);

    const seatMap = await this.loadSeatCountsByBookingIds(settledBookings.map((b) => b.id));

    const trendMap = new Map<
      string,
      {
        bucketDate: string;
        currency: string;
        grossMinor: bigint;
        refundsMinor: bigint;
        onlineMinor: bigint;
        posMinor: bigint;
        bookingsCount: number;
        ticketsSold: number;
      }
    >();

    const channelMap = new Map<
      string,
      {
        channel: 'ONLINE' | 'POS';
        currency: string;
        settledBookings: number;
        ticketsSold: number;
        grossMinor: bigint;
      }
    >();

    const currencyTotalsMinor = new Map<string, bigint>();

    for (const b of settledBookings) {
      const bucket = getBucketDateKey(b.createdAt, window.timezone, granularity);
      const tKey = `${bucket}:${b.currency}`;
      const amt = parseDecimalToMinorUnits(b.totalAmount);
      const seatsCount = seatMap.get(b.id) ?? 0;

      const tEntry = trendMap.get(tKey) ?? {
        bucketDate: bucket,
        currency: b.currency,
        grossMinor: 0n,
        refundsMinor: 0n,
        onlineMinor: 0n,
        posMinor: 0n,
        bookingsCount: 0,
        ticketsSold: 0,
      };
      tEntry.grossMinor += amt;
      tEntry.bookingsCount += 1;
      tEntry.ticketsSold += seatsCount;
      if (b.channel === 'ONLINE') {
        tEntry.onlineMinor += amt;
      } else {
        tEntry.posMinor += amt;
      }
      trendMap.set(tKey, tEntry);

      const ch = b.channel === 'ONLINE' ? 'ONLINE' : 'POS';
      const cKey = `${ch}:${b.currency}`;
      const cEntry = channelMap.get(cKey) ?? {
        channel: ch,
        currency: b.currency,
        settledBookings: 0,
        ticketsSold: 0,
        grossMinor: 0n,
      };
      cEntry.settledBookings += 1;
      cEntry.ticketsSold += seatsCount;
      cEntry.grossMinor += amt;
      channelMap.set(cKey, cEntry);

      currencyTotalsMinor.set(b.currency, (currencyTotalsMinor.get(b.currency) ?? 0n) + amt);
    }

    for (const r of settledRefunds) {
      if (r.refund.status !== 'SUCCEEDED') continue;
      const bucket = getBucketDateKey(r.refund.createdAt, window.timezone, granularity);
      const tKey = `${bucket}:${r.refund.currency}`;
      const tEntry = trendMap.get(tKey) ?? {
        bucketDate: bucket,
        currency: r.refund.currency,
        grossMinor: 0n,
        refundsMinor: 0n,
        onlineMinor: 0n,
        posMinor: 0n,
        bookingsCount: 0,
        ticketsSold: 0,
      };
      tEntry.refundsMinor += parseDecimalToMinorUnits(r.refund.amount);
      trendMap.set(tKey, tEntry);
    }

    const trend = Array.from(trendMap.values())
      .sort(
        (a, b) => a.bucketDate.localeCompare(b.bucketDate) || a.currency.localeCompare(b.currency),
      )
      .map((item) => ({
        bucketDate: item.bucketDate,
        currency: item.currency,
        grossRevenue: formatMinorUnitsToDecimal(item.grossMinor),
        refundsAmount: formatMinorUnitsToDecimal(item.refundsMinor),
        netRevenue: formatMinorUnitsToDecimal(item.grossMinor - item.refundsMinor),
        onlineRevenue: formatMinorUnitsToDecimal(item.onlineMinor),
        posRevenue: formatMinorUnitsToDecimal(item.posMinor),
        bookingsCount: item.bookingsCount,
        ticketsSold: item.ticketsSold,
      }));

    const byChannel = Array.from(channelMap.values()).map((c) => {
      const denom = Number(currencyTotalsMinor.get(c.currency) ?? 0n);
      return {
        channel: c.channel,
        currency: c.currency,
        settledBookings: c.settledBookings,
        ticketsSold: c.ticketsSold,
        grossRevenue: formatMinorUnitsToDecimal(c.grossMinor),
        sharePct: safePercentage(Number(c.grossMinor), denom),
      };
    });

    return {
      overview,
      trend,
      byChannel,
      byPaymentMethod,
      byBranch,
    };
  }

  async getBranchComparisons(ctx: AnalyticsExecutionContext): Promise<BranchComparisonItemDto[]> {
    const window = this.resolveWindow(ctx);
    const db = this.databaseService.getClient();
    const effectiveBranchId = ctx.scope === 'BRANCH' ? ctx.branchId : (ctx.query.branchId ?? null);

    const [branchRows, settledBookings, settledRefunds, occupancyRows, ticketRows] =
      await Promise.all([
        db
          .select()
          .from(branches)
          .where(effectiveBranchId ? eq(branches.id, effectiveBranchId) : undefined),
        this.queryBookingsInRange(ctx, window.startUtc, window.endExclusiveUtc, null, true),
        this.queryRefundsInRange(ctx, window.startUtc, window.endExclusiveUtc, null),
        this.getShowtimeOccupancy(ctx),
        db
          .select({
            branchId: tickets.branchId,
            status: tickets.status,
          })
          .from(tickets)
          .where(
            and(
              gte(tickets.issuedAt, window.startUtc),
              lt(tickets.issuedAt, window.endExclusiveUtc),
              ...(effectiveBranchId ? [eq(tickets.branchId, effectiveBranchId)] : []),
            ),
          ),
      ]);

    const seatMap = await this.loadSeatCountsByBookingIds(settledBookings.map((b) => b.id));

    return branchRows
      .filter((b) => !ctx.query.currency || b.currency === ctx.query.currency.toUpperCase())
      .map((branch) => {
        const bBookings = settledBookings.filter((b) => b.branchId === branch.id);
        const bRefunds = settledRefunds.filter(
          (r) => r.branchId === branch.id && r.refund.status === 'SUCCEEDED',
        );
        const bOcc = occupancyRows.filter((s) => s.branchId === branch.id);
        const bTickets = ticketRows.filter((t) => t.branchId === branch.id);

        let grossMinor = 0n;
        let onlineMinor = 0n;
        let posMinor = 0n;
        let ticketsSold = 0;

        for (const row of bBookings) {
          const amt = parseDecimalToMinorUnits(row.totalAmount);
          grossMinor += amt;
          ticketsSold += seatMap.get(row.id) ?? 0;
          if (row.channel === 'ONLINE') onlineMinor += amt;
          else posMinor += amt;
        }

        const refundsMinor = bRefunds.reduce(
          (sum, r) => sum + parseDecimalToMinorUnits(r.refund.amount),
          0n,
        );
        const cap = bOcc.reduce((sum, s) => sum + s.sellableCapacity, 0);
        const sold = bOcc.reduce((sum, s) => sum + s.soldSeats, 0);

        const eligibleTickets = bTickets.filter(
          (t) => t.status === 'ISSUED' || t.status === 'CHECKED_IN',
        ).length;
        const checkedInTickets = bTickets.filter((t) => t.status === 'CHECKED_IN').length;

        return {
          branchId: branch.id,
          branchCode: branch.code,
          branchName: branch.name,
          city: branch.city,
          currency: branch.currency,
          timezone: branch.timezone,
          grossRevenue: formatMinorUnitsToDecimal(grossMinor),
          refundsAmount: formatMinorUnitsToDecimal(refundsMinor),
          netRevenue: formatMinorUnitsToDecimal(grossMinor - refundsMinor),
          onlineRevenue: formatMinorUnitsToDecimal(onlineMinor),
          posRevenue: formatMinorUnitsToDecimal(posMinor),
          settledBookings: bBookings.length,
          ticketsSold,
          occupancyRatePct: safePercentage(sold, cap),
          checkInRatePct: safePercentage(checkedInTickets, eligibleTickets),
          refundRatePct: safePercentage(Number(refundsMinor), Number(grossMinor)),
        };
      })
      .sort((a, b) => Number(b.netRevenue) - Number(a.netRevenue));
  }

  async getShowtimeOccupancy(ctx: AnalyticsExecutionContext): Promise<ShowtimeOccupancyItemDto[]> {
    const window = this.resolveWindow(ctx);
    const db = this.databaseService.getClient();
    const effectiveBranchId = ctx.scope === 'BRANCH' ? ctx.branchId : (ctx.query.branchId ?? null);

    const conditions = [
      gte(showtimes.startTime, window.startUtc),
      lt(showtimes.startTime, window.endExclusiveUtc),
    ];
    if (effectiveBranchId) conditions.push(eq(showtimes.branchId, effectiveBranchId));
    if (ctx.query.movieId) conditions.push(eq(showtimes.movieId, ctx.query.movieId));
    if (ctx.query.cinemaId) conditions.push(eq(screens.cinemaId, ctx.query.cinemaId));

    const stRows = await db
      .select({
        showtime: showtimes,
        branchName: branches.name,
        branchCurrency: branches.currency,
        branchTimezone: branches.timezone,
        cinemaName: cinemas.name,
        screenName: screens.name,
        movieTitle: movies.title,
        layoutVersionNumber: screenLayoutVersions.versionNumber,
      })
      .from(showtimes)
      .innerJoin(branches, eq(branches.id, showtimes.branchId))
      .innerJoin(screens, eq(screens.id, showtimes.screenId))
      .innerJoin(cinemas, eq(cinemas.id, screens.cinemaId))
      .innerJoin(movies, eq(movies.id, showtimes.movieId))
      .innerJoin(screenLayoutVersions, eq(screenLayoutVersions.id, showtimes.layoutVersionId))
      .where(and(...conditions))
      .orderBy(desc(showtimes.startTime));

    if (stRows.length === 0) {
      return [];
    }

    const showtimeIds = stRows.map((r) => r.showtime.id);
    const [seatStatusRows, settledBookingRows] = await Promise.all([
      db
        .select({
          showtimeId: showtimeSeats.showtimeId,
          status: showtimeSeats.status,
          cnt: sql<number>`count(*)::int`,
        })
        .from(showtimeSeats)
        .where(inArray(showtimeSeats.showtimeId, showtimeIds))
        .groupBy(showtimeSeats.showtimeId, showtimeSeats.status),
      db
        .select({
          showtimeId: bookings.showtimeId,
          totalAmount: bookings.totalAmount,
          channel: bookings.channel,
        })
        .from(bookings)
        .where(
          and(
            inArray(bookings.showtimeId, showtimeIds),
            inArray(bookings.status, [...SETTLED_BOOKING_STATUSES]),
            ...(ctx.query.channel && ctx.query.channel !== 'ALL'
              ? [eq(bookings.channel, ctx.query.channel)]
              : []),
          ),
        ),
    ]);

    const seatStatsByShowtime = new Map<
      string,
      { sold: number; held: number; blocked: number; available: number; sellable: number }
    >();
    for (const s of seatStatusRows) {
      const entry = seatStatsByShowtime.get(s.showtimeId) ?? {
        sold: 0,
        held: 0,
        blocked: 0,
        available: 0,
        sellable: 0,
      };
      const c = Number(s.cnt ?? 0);
      if (s.status !== 'UNAVAILABLE') {
        entry.sellable += c;
      }
      if (s.status === 'SOLD' || s.status === 'BOOKED') entry.sold += c;
      else if (s.status === 'HELD') entry.held += c;
      else if (s.status === 'BLOCKED') entry.blocked += c;
      else if (s.status === 'AVAILABLE') entry.available += c;
      seatStatsByShowtime.set(s.showtimeId, entry);
    }

    const revenueByShowtime = new Map<string, bigint>();
    for (const b of settledBookingRows) {
      revenueByShowtime.set(
        b.showtimeId,
        (revenueByShowtime.get(b.showtimeId) ?? 0n) + parseDecimalToMinorUnits(b.totalAmount),
      );
    }

    return stRows
      .filter(
        (r) =>
          !ctx.query.currency ||
          (r.showtime.pricingCurrency ?? r.branchCurrency) === ctx.query.currency.toUpperCase(),
      )
      .map((r) => {
        const stats = seatStatsByShowtime.get(r.showtime.id) ?? {
          sold: 0,
          held: 0,
          blocked: 0,
          available: 0,
          sellable: 0,
        };
        const grossMinor = revenueByShowtime.get(r.showtime.id) ?? 0n;
        const iso = r.showtime.startTime.toISOString();
        return {
          showtimeId: r.showtime.id,
          branchId: r.showtime.branchId,
          branchName: r.branchName,
          cinemaName: r.cinemaName,
          screenName: r.screenName,
          movieId: r.showtime.movieId,
          movieTitle: r.movieTitle,
          startTime: iso,
          localDate: getBucketDateKey(iso, r.branchTimezone, 'day'),
          localStartTime: new Intl.DateTimeFormat('en-GB', {
            timeZone: r.branchTimezone || 'UTC',
            hour: '2-digit',
            minute: '2-digit',
            hour12: false,
          }).format(r.showtime.startTime),
          status: r.showtime.status,
          currency: r.showtime.pricingCurrency ?? r.branchCurrency,
          layoutVersionNumber: r.layoutVersionNumber,
          sellableCapacity: stats.sellable,
          soldSeats: stats.sold,
          heldSeats: stats.held,
          blockedSeats: stats.blocked,
          availableSeats: stats.available,
          occupancyRatePct: safePercentage(stats.sold, stats.sellable),
          grossRevenue: formatMinorUnitsToDecimal(grossMinor),
        };
      });
  }

  async getMoviePerformance(ctx: AnalyticsExecutionContext): Promise<MoviePerformanceItemDto[]> {
    const window = this.resolveWindow(ctx);
    const db = this.databaseService.getClient();
    const cinemaShowtimeIds = await this.resolveEffectiveShowtimeIds(ctx);
    const effectiveBranchId = ctx.scope === 'BRANCH' ? ctx.branchId : (ctx.query.branchId ?? null);

    const [settledBookings, settledRefunds, occupancyRows, ticketRows, movieRows] =
      await Promise.all([
        this.queryBookingsInRange(
          ctx,
          window.startUtc,
          window.endExclusiveUtc,
          cinemaShowtimeIds,
          true,
        ),
        this.queryRefundsInRange(ctx, window.startUtc, window.endExclusiveUtc, cinemaShowtimeIds),
        this.getShowtimeOccupancy(ctx),
        db
          .select({
            showtimeId: tickets.showtimeId,
            status: tickets.status,
            movieTitle: tickets.movieTitleSnapshot,
          })
          .from(tickets)
          .where(
            and(
              gte(tickets.issuedAt, window.startUtc),
              lt(tickets.issuedAt, window.endExclusiveUtc),
              ...(effectiveBranchId ? [eq(tickets.branchId, effectiveBranchId)] : []),
            ),
          ),
        db
          .select({
            id: movies.id,
            title: movies.title,
            slug: movies.slug,
            releaseDate: movies.releaseDate,
          })
          .from(movies),
      ]);

    const seatMap = await this.loadSeatCountsByBookingIds(settledBookings.map((b) => b.id));
    const movieMetaMap = new Map(movieRows.map((m) => [m.id, m]));
    const showtimeMovieMap = new Map(occupancyRows.map((s) => [s.showtimeId, s.movieId]));

    const grouped = new Map<
      string,
      {
        movieId: string | null;
        title: string;
        slug: string | null;
        releaseDate: string | null;
        currency: string;
        showtimeIds: Set<string>;
        ticketsSold: number;
        settledBookings: number;
        grossMinor: bigint;
        refundsMinor: bigint;
        capacity: number;
        occupied: number;
        eligibleTickets: number;
        checkedInTickets: number;
      }
    >();

    const ensureEntry = (movieId: string | null, fallbackTitle: string, currency: string) => {
      const meta = movieId ? movieMetaMap.get(movieId) : undefined;
      const key = `${movieId ?? fallbackTitle}:${currency}`;
      let entry = grouped.get(key);
      if (!entry) {
        entry = {
          movieId,
          title: meta?.title ?? fallbackTitle,
          slug: meta?.slug ?? null,
          releaseDate: meta?.releaseDate ?? null,
          currency,
          showtimeIds: new Set(),
          ticketsSold: 0,
          settledBookings: 0,
          grossMinor: 0n,
          refundsMinor: 0n,
          capacity: 0,
          occupied: 0,
          eligibleTickets: 0,
          checkedInTickets: 0,
        };
        grouped.set(key, entry);
      }
      return entry;
    };

    for (const st of occupancyRows) {
      const entry = ensureEntry(st.movieId, st.movieTitle, st.currency);
      entry.showtimeIds.add(st.showtimeId);
      entry.capacity += st.sellableCapacity;
      entry.occupied += st.soldSeats;
    }

    for (const b of settledBookings) {
      const entry = ensureEntry(
        b.movieIdSnapshot ?? null,
        b.movieTitleSnapshot ?? 'Feature Film',
        b.currency,
      );
      entry.settledBookings += 1;
      entry.ticketsSold += seatMap.get(b.id) ?? 0;
      entry.grossMinor += parseDecimalToMinorUnits(b.totalAmount);
    }

    const bookingMovieMap = new Map(
      settledBookings.map((b) => [b.id, b.movieIdSnapshot ?? b.movieTitleSnapshot ?? null]),
    );
    for (const r of settledRefunds) {
      if (r.refund.status !== 'SUCCEEDED') continue;
      const mId = r.movieId ?? bookingMovieMap.get(r.refund.bookingId) ?? null;
      const key = `${mId ?? 'Feature Film'}:${r.refund.currency}`;
      const existing = grouped.get(key);
      if (existing) {
        existing.refundsMinor += parseDecimalToMinorUnits(r.refund.amount);
      }
    }

    for (const t of ticketRows) {
      const mId = showtimeMovieMap.get(t.showtimeId);
      if (!mId) continue;
      for (const entry of grouped.values()) {
        if (entry.movieId === mId) {
          if (t.status === 'ISSUED' || t.status === 'CHECKED_IN') entry.eligibleTickets += 1;
          if (t.status === 'CHECKED_IN') entry.checkedInTickets += 1;
        }
      }
    }

    return Array.from(grouped.values())
      .map((item) => ({
        movieId: item.movieId,
        title: item.title,
        slug: item.slug,
        releaseDate: item.releaseDate,
        currency: item.currency,
        showtimesCount: item.showtimeIds.size,
        ticketsSold: item.ticketsSold,
        settledBookings: item.settledBookings,
        grossRevenue: formatMinorUnitsToDecimal(item.grossMinor),
        refundsAmount: formatMinorUnitsToDecimal(item.refundsMinor),
        netRevenue: formatMinorUnitsToDecimal(item.grossMinor - item.refundsMinor),
        occupancyRatePct: safePercentage(item.occupied, item.capacity),
        checkInRatePct: safePercentage(item.checkedInTickets, item.eligibleTickets),
      }))
      .sort((a, b) => Number(b.netRevenue) - Number(a.netRevenue));
  }

  async getBookingFunnelAnalytics(
    ctx: AnalyticsExecutionContext,
  ): Promise<BookingFunnelAnalyticsDto> {
    const window = this.resolveWindow(ctx);
    const cinemaShowtimeIds = await this.resolveEffectiveShowtimeIds(ctx);
    const db = this.databaseService.getClient();
    const effectiveBranchId = ctx.scope === 'BRANCH' ? ctx.branchId : (ctx.query.branchId ?? null);

    const [allBookings, holdRows] = await Promise.all([
      this.queryBookingsInRange(
        ctx,
        window.startUtc,
        window.endExclusiveUtc,
        cinemaShowtimeIds,
        false,
      ),
      db
        .select({
          status: seatHolds.status,
          cnt: sql<number>`count(*)::int`,
        })
        .from(seatHolds)
        .innerJoin(showtimes, eq(showtimes.id, seatHolds.showtimeId))
        .where(
          and(
            gte(seatHolds.createdAt, window.startUtc),
            lt(seatHolds.createdAt, window.endExclusiveUtc),
            ...(effectiveBranchId ? [eq(showtimes.branchId, effectiveBranchId)] : []),
            ...(ctx.query.movieId ? [eq(showtimes.movieId, ctx.query.movieId)] : []),
          ),
        )
        .groupBy(seatHolds.status),
    ]);

    let confirmedCount = 0;
    let pendingCount = 0;
    let expiredCount = 0;
    let cancelledCount = 0;
    let failedCount = 0;
    let refundedCount = 0;
    let partiallyRefundedCount = 0;

    const channelMap = new Map<'ONLINE' | 'POS', { initiated: number; confirmed: number }>([
      ['ONLINE', { initiated: 0, confirmed: 0 }],
      ['POS', { initiated: 0, confirmed: 0 }],
    ]);

    for (const b of allBookings) {
      const ch = b.channel === 'ONLINE' ? 'ONLINE' : 'POS';
      const chStats = channelMap.get(ch)!;
      chStats.initiated += 1;

      const isSettled = (SETTLED_BOOKING_STATUSES as readonly string[]).includes(b.status);
      if (isSettled) {
        confirmedCount += 1;
        chStats.confirmed += 1;
      }
      if (b.status === 'PENDING') pendingCount += 1;
      else if (b.status === 'EXPIRED') expiredCount += 1;
      else if (b.status === 'CANCELLED') cancelledCount += 1;
      else if (b.status === 'FAILED') failedCount += 1;
      else if (b.status === 'REFUNDED') refundedCount += 1;
      else if (b.status === 'PARTIALLY_REFUNDED') partiallyRefundedCount += 1;
    }

    const initiatedCount = allBookings.length;
    const consumedHoldsCount = holdRows
      .filter((h) => h.status === 'CONSUMED')
      .reduce((s, h) => s + Number(h.cnt ?? 0), 0);
    const expiredHoldsCount = holdRows
      .filter((h) => h.status === 'EXPIRED')
      .reduce((s, h) => s + Number(h.cnt ?? 0), 0);

    return {
      fromDate: window.fromDate,
      toDate: window.toDate,
      timezone: window.timezone,
      initiatedCount,
      confirmedCount,
      pendingCount,
      expiredCount,
      cancelledCount,
      failedCount,
      refundedCount,
      partiallyRefundedCount,
      conversionRatePct: safePercentage(confirmedCount, initiatedCount),
      cancellationRatePct: safePercentage(cancelledCount, initiatedCount),
      expirationRatePct: safePercentage(expiredCount, initiatedCount),
      consumedHoldsCount,
      expiredHoldsCount,
      byChannel: (['ONLINE', 'POS'] as const).map((channel) => {
        const st = channelMap.get(channel)!;
        return {
          channel,
          initiatedCount: st.initiated,
          confirmedCount: st.confirmed,
          conversionRatePct: safePercentage(st.confirmed, st.initiated),
        };
      }),
    };
  }

  async getPaymentAnalytics(
    ctx: AnalyticsExecutionContext,
  ): Promise<PaymentMethodAnalyticsItemDto[]> {
    const window = this.resolveWindow(ctx);
    const cinemaShowtimeIds = await this.resolveEffectiveShowtimeIds(ctx);
    if (cinemaShowtimeIds !== null && cinemaShowtimeIds.length === 0) {
      return [];
    }

    const db = this.databaseService.getClient();
    const effectiveBranchId = ctx.scope === 'BRANCH' ? ctx.branchId : (ctx.query.branchId ?? null);

    const conditions = [
      gte(payments.createdAt, window.startUtc),
      lt(payments.createdAt, window.endExclusiveUtc),
    ];
    if (effectiveBranchId) conditions.push(eq(bookings.branchId, effectiveBranchId));
    if (ctx.query.movieId) conditions.push(eq(bookings.movieIdSnapshot, ctx.query.movieId));
    if (ctx.query.channel && ctx.query.channel !== 'ALL') {
      conditions.push(eq(bookings.channel, ctx.query.channel));
    }
    if (ctx.query.currency)
      conditions.push(eq(payments.currency, ctx.query.currency.toUpperCase()));
    if (cinemaShowtimeIds !== null)
      conditions.push(inArray(bookings.showtimeId, cinemaShowtimeIds));

    const rows = await db
      .select({
        paymentMethod: payments.paymentMethod,
        provider: payments.provider,
        currency: payments.currency,
        status: payments.status,
        amount: payments.amount,
      })
      .from(payments)
      .innerJoin(bookings, eq(bookings.id, payments.bookingId))
      .where(and(...conditions));

    const grouped = new Map<
      string,
      {
        paymentMethod: string;
        provider: string;
        currency: string;
        attemptCount: number;
        succeededCount: number;
        failedCount: number;
        pendingCount: number;
        grossPaidMinor: bigint;
      }
    >();

    for (const r of rows) {
      const key = `${r.paymentMethod}:${r.provider}:${r.currency}`;
      const entry = grouped.get(key) ?? {
        paymentMethod: r.paymentMethod,
        provider: r.provider,
        currency: r.currency,
        attemptCount: 0,
        succeededCount: 0,
        failedCount: 0,
        pendingCount: 0,
        grossPaidMinor: 0n,
      };
      entry.attemptCount += 1;
      if ((PAID_PAYMENT_STATUSES as readonly string[]).includes(r.status)) {
        entry.succeededCount += 1;
        entry.grossPaidMinor += parseDecimalToMinorUnits(r.amount);
      } else if (r.status === 'FAILED' || r.status === 'CANCELLED') {
        entry.failedCount += 1;
      } else {
        entry.pendingCount += 1;
      }
      grouped.set(key, entry);
    }

    return Array.from(grouped.values()).map((item) => ({
      paymentMethod: item.paymentMethod,
      provider: item.provider,
      currency: item.currency,
      attemptCount: item.attemptCount,
      succeededCount: item.succeededCount,
      failedCount: item.failedCount,
      pendingCount: item.pendingCount,
      successRatePct: safePercentage(item.succeededCount, item.succeededCount + item.failedCount),
      grossPaidAmount: formatMinorUnitsToDecimal(item.grossPaidMinor),
    }));
  }

  async getRefundAnalytics(ctx: AnalyticsExecutionContext): Promise<RefundAnalyticsDto> {
    const window = this.resolveWindow(ctx);
    const cinemaShowtimeIds = await this.resolveEffectiveShowtimeIds(ctx);
    const [refundRows, settledBookings] = await Promise.all([
      this.queryRefundsInRange(ctx, window.startUtc, window.endExclusiveUtc, cinemaShowtimeIds),
      this.queryBookingsInRange(
        ctx,
        window.startUtc,
        window.endExclusiveUtc,
        cinemaShowtimeIds,
        true,
      ),
    ]);

    const grossMinorByCurrency = new Map<string, bigint>();
    for (const b of settledBookings) {
      grossMinorByCurrency.set(
        b.currency,
        (grossMinorByCurrency.get(b.currency) ?? 0n) + parseDecimalToMinorUnits(b.totalAmount),
      );
    }

    const currencyMap = new Map<
      string,
      {
        currency: string;
        succeededCount: number;
        succeededMinor: bigint;
        pendingCount: number;
        pendingMinor: bigint;
        failedCount: number;
        partialBookingIds: Set<string>;
        fullBookingIds: Set<string>;
      }
    >();

    const reasonMap = new Map<
      string,
      { reason: string; count: number; minor: bigint; currency: string }
    >();

    for (const row of refundRows) {
      const c = row.refund.currency;
      const entry = currencyMap.get(c) ?? {
        currency: c,
        succeededCount: 0,
        succeededMinor: 0n,
        pendingCount: 0,
        pendingMinor: 0n,
        failedCount: 0,
        partialBookingIds: new Set(),
        fullBookingIds: new Set(),
      };
      const amt = parseDecimalToMinorUnits(row.refund.amount);

      if (row.refund.status === 'SUCCEEDED') {
        entry.succeededCount += 1;
        entry.succeededMinor += amt;
        if (row.bookingStatus === 'PARTIALLY_REFUNDED') {
          entry.partialBookingIds.add(row.refund.bookingId);
        } else {
          entry.fullBookingIds.add(row.refund.bookingId);
        }

        const reasonKey = `${row.refund.reason}:${c}`;
        const rEntry = reasonMap.get(reasonKey) ?? {
          reason: row.refund.reason,
          count: 0,
          minor: 0n,
          currency: c,
        };
        rEntry.count += 1;
        rEntry.minor += amt;
        reasonMap.set(reasonKey, rEntry);
      } else if (row.refund.status === 'PENDING' || row.refund.status === 'PROCESSING') {
        entry.pendingCount += 1;
        entry.pendingMinor += amt;
      } else {
        entry.failedCount += 1;
      }

      currencyMap.set(c, entry);
    }

    return {
      fromDate: window.fromDate,
      toDate: window.toDate,
      timezone: window.timezone,
      byCurrency: Array.from(currencyMap.values()).map((item) => {
        const grossMinor = grossMinorByCurrency.get(item.currency) ?? 0n;
        return {
          currency: item.currency,
          succeededCount: item.succeededCount,
          succeededAmount: formatMinorUnitsToDecimal(item.succeededMinor),
          pendingCount: item.pendingCount,
          pendingAmount: formatMinorUnitsToDecimal(item.pendingMinor),
          failedCount: item.failedCount,
          partialRefundBookingsCount: item.partialBookingIds.size,
          fullRefundBookingsCount: item.fullBookingIds.size,
          refundRatePct: safePercentage(Number(item.succeededMinor), Number(grossMinor)),
        };
      }),
      reasonsSummary: Array.from(reasonMap.values())
        .sort((a, b) => b.count - a.count)
        .map((r) => ({
          reason: r.reason,
          count: r.count,
          amount: formatMinorUnitsToDecimal(r.minor),
          currency: r.currency,
        })),
      recentRefunds: refundRows.slice(0, 25).map((r) => ({
        refundId: r.refund.id,
        bookingReference: r.bookingReference,
        branchId: r.branchId,
        branchName: r.branchName,
        amount: r.refund.amount,
        currency: r.refund.currency,
        status: r.refund.status,
        reason: r.refund.reason,
        processedAt: r.refund.processedAt ? r.refund.processedAt.toISOString() : null,
        createdAt: r.refund.createdAt.toISOString(),
      })),
    };
  }

  async getCashierPerformance(
    ctx: AnalyticsExecutionContext,
  ): Promise<CashierPerformanceItemDto[]> {
    const window = this.resolveWindow(ctx);
    const db = this.databaseService.getClient();
    const effectiveBranchId = ctx.scope === 'BRANCH' ? ctx.branchId : (ctx.query.branchId ?? null);

    const rows = await db
      .select({
        shift: cashierShifts,
        branchName: branches.name,
        email: users.email,
        displayName: userProfiles.displayName,
        firstName: userProfiles.firstName,
        lastName: userProfiles.lastName,
        rec: cashReconciliations,
      })
      .from(cashierShifts)
      .innerJoin(branches, eq(branches.id, cashierShifts.branchId))
      .innerJoin(users, eq(users.id, cashierShifts.employeeId))
      .leftJoin(userProfiles, eq(userProfiles.userId, users.id))
      .leftJoin(cashReconciliations, eq(cashReconciliations.shiftId, cashierShifts.id))
      .where(
        and(
          gte(cashierShifts.openedAt, window.startUtc),
          lt(cashierShifts.openedAt, window.endExclusiveUtc),
          ...(effectiveBranchId ? [eq(cashierShifts.branchId, effectiveBranchId)] : []),
          ...(ctx.query.currency
            ? [eq(cashierShifts.currency, ctx.query.currency.toUpperCase())]
            : []),
        ),
      );

    const grouped = new Map<
      string,
      {
        employeeId: string;
        employeeName: string;
        branchId: string;
        branchName: string;
        currency: string;
        shiftsCount: number;
        closedShiftsCount: number;
        transactionsCount: number;
        cashMinor: bigint;
        cardMinor: bigint;
        mobileMinor: bigint;
        otherMinor: bigint;
        refundMinor: bigint;
        expectedMinor: bigint;
        actualMinor: bigint;
        varianceMinor: bigint;
        balancedShiftsCount: number;
        overShiftsCount: number;
        shortShiftsCount: number;
        pendingApprovalsCount: number;
      }
    >();

    for (const r of rows) {
      const empName =
        r.displayName || `${r.firstName ?? ''} ${r.lastName ?? ''}`.trim() || r.email || 'Cashier';
      const key = `${r.shift.employeeId}:${r.shift.branchId}:${r.shift.currency}`;
      const entry = grouped.get(key) ?? {
        employeeId: r.shift.employeeId,
        employeeName: empName,
        branchId: r.shift.branchId,
        branchName: r.branchName,
        currency: r.shift.currency,
        shiftsCount: 0,
        closedShiftsCount: 0,
        transactionsCount: 0,
        cashMinor: 0n,
        cardMinor: 0n,
        mobileMinor: 0n,
        otherMinor: 0n,
        refundMinor: 0n,
        expectedMinor: 0n,
        actualMinor: 0n,
        varianceMinor: 0n,
        balancedShiftsCount: 0,
        overShiftsCount: 0,
        shortShiftsCount: 0,
        pendingApprovalsCount: 0,
      };

      entry.shiftsCount += 1;
      if (r.shift.status === 'CLOSED') entry.closedShiftsCount += 1;
      entry.transactionsCount += r.shift.transactionCount;
      entry.cashMinor += parseDecimalToMinorUnits(r.shift.cashSalesTotal);
      entry.cardMinor += parseDecimalToMinorUnits(r.shift.cardSalesTotal);
      entry.mobileMinor += parseDecimalToMinorUnits(r.shift.mobileSalesTotal);
      entry.otherMinor += parseDecimalToMinorUnits(r.shift.otherSalesTotal);
      entry.refundMinor += parseDecimalToMinorUnits(r.shift.cashRefundsTotal);

      if (r.shift.approvalStatus === 'PENDING_APPROVAL') {
        entry.pendingApprovalsCount += 1;
      }

      if (r.rec) {
        entry.expectedMinor += parseDecimalToMinorUnits(r.rec.expectedCash);
        entry.actualMinor += parseDecimalToMinorUnits(r.rec.actualCash);
        entry.varianceMinor += parseDecimalToMinorUnits(r.rec.difference);
        if (r.rec.status === 'BALANCED') entry.balancedShiftsCount += 1;
        else if (r.rec.status === 'OVER') entry.overShiftsCount += 1;
        else if (r.rec.status === 'SHORT') entry.shortShiftsCount += 1;
      }

      grouped.set(key, entry);
    }

    return Array.from(grouped.values()).map((item) => ({
      employeeId: item.employeeId,
      employeeName: item.employeeName,
      branchId: item.branchId,
      branchName: item.branchName,
      currency: item.currency,
      shiftsCount: item.shiftsCount,
      closedShiftsCount: item.closedShiftsCount,
      transactionsCount: item.transactionsCount,
      cashSalesTotal: formatMinorUnitsToDecimal(item.cashMinor),
      cardSalesTotal: formatMinorUnitsToDecimal(item.cardMinor),
      mobileSalesTotal: formatMinorUnitsToDecimal(item.mobileMinor),
      otherSalesTotal: formatMinorUnitsToDecimal(item.otherMinor),
      grossSalesTotal: formatMinorUnitsToDecimal(
        item.cashMinor + item.cardMinor + item.mobileMinor + item.otherMinor,
      ),
      cashRefundsTotal: formatMinorUnitsToDecimal(item.refundMinor),
      expectedCashTotal: formatMinorUnitsToDecimal(item.expectedMinor),
      actualCashTotal: formatMinorUnitsToDecimal(item.actualMinor),
      varianceTotal: formatMinorUnitsToDecimal(item.varianceMinor),
      balancedShiftsCount: item.balancedShiftsCount,
      overShiftsCount: item.overShiftsCount,
      shortShiftsCount: item.shortShiftsCount,
      pendingApprovalsCount: item.pendingApprovalsCount,
    }));
  }

  async getCheckInAnalytics(ctx: AnalyticsExecutionContext): Promise<CheckInAnalyticsDto> {
    const window = this.resolveWindow(ctx);
    const cinemaShowtimeIds = await this.resolveEffectiveShowtimeIds(ctx);
    if (cinemaShowtimeIds !== null && cinemaShowtimeIds.length === 0) {
      return {
        fromDate: window.fromDate,
        toDate: window.toDate,
        timezone: window.timezone,
        issuedEligibleCount: 0,
        checkedInCount: 0,
        revokedCount: 0,
        expiredCount: 0,
        checkInRatePct: '0.00',
        scanAttemptsTotal: 0,
        validScanCount: 0,
        rejectedScanCount: 0,
        byVerificationMethod: [],
        byRejectionResult: [],
        byBranch: [],
      };
    }

    const db = this.databaseService.getClient();
    const effectiveBranchId = ctx.scope === 'BRANCH' ? ctx.branchId : (ctx.query.branchId ?? null);

    const [ticketRows, scanRows] = await Promise.all([
      db
        .select({
          status: tickets.status,
          branchId: tickets.branchId,
          branchName: tickets.branchNameSnapshot,
        })
        .from(tickets)
        .where(
          and(
            gte(tickets.issuedAt, window.startUtc),
            lt(tickets.issuedAt, window.endExclusiveUtc),
            ...(effectiveBranchId ? [eq(tickets.branchId, effectiveBranchId)] : []),
            ...(cinemaShowtimeIds !== null ? [inArray(tickets.showtimeId, cinemaShowtimeIds)] : []),
          ),
        ),
      db
        .select({
          branchId: ticketScanLogs.branchId,
          branchName: branches.name,
          method: ticketScanLogs.verificationMethod,
          resultCode: ticketScanLogs.resultCode,
        })
        .from(ticketScanLogs)
        .innerJoin(branches, eq(branches.id, ticketScanLogs.branchId))
        .where(
          and(
            gte(ticketScanLogs.scannedAt, window.startUtc),
            lt(ticketScanLogs.scannedAt, window.endExclusiveUtc),
            ...(effectiveBranchId ? [eq(ticketScanLogs.branchId, effectiveBranchId)] : []),
          ),
        ),
    ]);

    let issuedEligibleCount = 0;
    let checkedInCount = 0;
    let revokedCount = 0;
    let expiredCount = 0;

    const branchMap = new Map<
      string,
      {
        branchId: string;
        branchName: string;
        eligible: number;
        checkedIn: number;
        scans: number;
        rejected: number;
      }
    >();

    for (const t of ticketRows) {
      const bEntry = branchMap.get(t.branchId) ?? {
        branchId: t.branchId,
        branchName: t.branchName,
        eligible: 0,
        checkedIn: 0,
        scans: 0,
        rejected: 0,
      };
      if (t.status === 'ISSUED' || t.status === 'CHECKED_IN') {
        issuedEligibleCount += 1;
        bEntry.eligible += 1;
      }
      if (t.status === 'CHECKED_IN') {
        checkedInCount += 1;
        bEntry.checkedIn += 1;
      }
      if (t.status === 'CANCELLED' || t.status === 'REFUNDED' || t.status === 'VOIDED') {
        revokedCount += 1;
      }
      if (t.status === 'EXPIRED') {
        expiredCount += 1;
      }
      branchMap.set(t.branchId, bEntry);
    }

    const methodMap = new Map<string, number>();
    const rejectionMap = new Map<string, number>();
    let validScanCount = 0;
    let rejectedScanCount = 0;

    for (const s of scanRows) {
      methodMap.set(s.method, (methodMap.get(s.method) ?? 0) + 1);
      const bEntry = branchMap.get(s.branchId) ?? {
        branchId: s.branchId,
        branchName: s.branchName,
        eligible: 0,
        checkedIn: 0,
        scans: 0,
        rejected: 0,
      };
      bEntry.scans += 1;
      if (s.resultCode === 'VALID') {
        validScanCount += 1;
      } else {
        rejectedScanCount += 1;
        bEntry.rejected += 1;
        rejectionMap.set(s.resultCode, (rejectionMap.get(s.resultCode) ?? 0) + 1);
      }
      branchMap.set(s.branchId, bEntry);
    }

    return {
      fromDate: window.fromDate,
      toDate: window.toDate,
      timezone: window.timezone,
      issuedEligibleCount,
      checkedInCount,
      revokedCount,
      expiredCount,
      checkInRatePct: safePercentage(checkedInCount, issuedEligibleCount),
      scanAttemptsTotal: scanRows.length,
      validScanCount,
      rejectedScanCount,
      byVerificationMethod: Array.from(methodMap.entries()).map(([method, count]) => ({
        method,
        count,
      })),
      byRejectionResult: Array.from(rejectionMap.entries()).map(([resultCode, count]) => ({
        resultCode,
        count,
      })),
      byBranch: Array.from(branchMap.values()).map((b) => ({
        branchId: b.branchId,
        branchName: b.branchName,
        eligibleCount: b.eligible,
        checkedInCount: b.checkedIn,
        checkInRatePct: safePercentage(b.checkedIn, b.eligible),
        scanAttemptsTotal: b.scans,
        rejectedScanCount: b.rejected,
      })),
    };
  }
}
