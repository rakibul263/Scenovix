import { Injectable } from '@nestjs/common';
import {
  and,
  bookings,
  bookingSeats,
  cashierShifts,
  cashReconciliations,
  desc,
  eq,
  gte,
  inArray,
  lte,
  payments,
  posTerminals,
  refunds,
  sql,
  userProfiles,
  users,
} from '@scenovix/database';
import {
  addMinorUnits,
  formatMinorUnitsToDecimal,
  parseDecimalToMinorUnits,
  type PosBranchReportsDto,
  type ReconciliationStatusValue,
  type ShiftApprovalStatusValue,
  subtractMinorUnits,
  utcToBranchLocalParts,
} from '@scenovix/shared';

import type { AuthenticatedUserContext } from '../../common/interfaces/request-context.interface';
import { DatabaseService } from '../../database/database.service';
import type { PosReportsQueryDto } from './dto/pos.dto';
import { PosAccessService } from './pos-access.service';
import { sanitizeCsvCell } from './pos-math.utils';

@Injectable()
export class PosReportsService {
  constructor(
    private readonly databaseService: DatabaseService,
    private readonly posAccessService: PosAccessService,
  ) {}

  async getBranchReports(
    actor: AuthenticatedUserContext,
    query: PosReportsQueryDto,
  ): Promise<PosBranchReportsDto> {
    const branch = await this.posAccessService.resolveEmployeeBranchContext(actor, query.branchId);
    const db = this.databaseService.getClient();

    const todayStr = utcToBranchLocalParts(new Date(), branch.branchTimezone).localDate;
    const fromDate = query.fromDate ?? todayStr;
    const toDate = query.toDate ?? todayStr;
    const startTs = new Date(`${fromDate}T00:00:00.000Z`);
    const endTs = new Date(`${toDate}T23:59:59.999Z`);

    const settledBookings = await db
      .select()
      .from(bookings)
      .where(
        and(
          eq(bookings.branchId, branch.branchId),
          gte(bookings.createdAt, startTs),
          lte(bookings.createdAt, endTs),
          inArray(bookings.status, ['CONFIRMED', 'PARTIALLY_REFUNDED', 'REFUNDED']),
        ),
      )
      .orderBy(desc(bookings.createdAt));

    const bookingIds = settledBookings.map((b) => b.id);

    const [seatCounts, paymentRows, refundRows, shiftRows, terminalRows, recRows] =
      await Promise.all([
        bookingIds.length > 0
          ? db
              .select({
                bookingId: bookingSeats.bookingId,
                seatCount: sql<number>`count(*)::int`,
              })
              .from(bookingSeats)
              .where(inArray(bookingSeats.bookingId, bookingIds))
              .groupBy(bookingSeats.bookingId)
          : Promise.resolve([]),
        bookingIds.length > 0
          ? db
              .select()
              .from(payments)
              .where(
                and(
                  inArray(payments.bookingId, bookingIds),
                  inArray(payments.status, ['PAID', 'PARTIALLY_REFUNDED', 'REFUNDED']),
                ),
              )
          : Promise.resolve([]),
        bookingIds.length > 0
          ? db
              .select()
              .from(refunds)
              .where(and(inArray(refunds.bookingId, bookingIds), eq(refunds.status, 'SUCCEEDED')))
          : Promise.resolve([]),
        db
          .select()
          .from(cashierShifts)
          .where(
            and(
              eq(cashierShifts.branchId, branch.branchId),
              gte(cashierShifts.openedAt, startTs),
              lte(cashierShifts.openedAt, endTs),
            ),
          )
          .orderBy(desc(cashierShifts.openedAt)),
        db.select().from(posTerminals).where(eq(posTerminals.branchId, branch.branchId)),
        db
          .select()
          .from(cashReconciliations)
          .where(
            and(
              eq(cashReconciliations.branchId, branch.branchId),
              gte(cashReconciliations.reconciledAt, startTs),
              lte(cashReconciliations.reconciledAt, endTs),
            ),
          ),
      ]);

    const userIds = Array.from(
      new Set([
        ...settledBookings.map((b) => b.soldByEmployeeId).filter((id): id is string => Boolean(id)),
        ...shiftRows.map((s) => s.employeeId),
      ]),
    );
    const userRows =
      userIds.length > 0
        ? await db
            .select({
              id: users.id,
              email: users.email,
              displayName: userProfiles.displayName,
              firstName: userProfiles.firstName,
              lastName: userProfiles.lastName,
            })
            .from(users)
            .leftJoin(userProfiles, eq(userProfiles.userId, users.id))
            .where(inArray(users.id, userIds))
        : [];

    const userName = (uid: string | null | undefined) => {
      if (!uid) return 'Online / System';
      const u = userRows.find((r) => r.id === uid);
      if (!u) return 'Unknown Staff';
      return u.displayName || `${u.firstName ?? ''} ${u.lastName ?? ''}`.trim() || u.email;
    };

    const seatsPerBooking = new Map(seatCounts.map((s) => [s.bookingId, Number(s.seatCount ?? 0)]));
    const termMap = new Map(terminalRows.map((t) => [t.id, t]));
    const recByShift = new Map(recRows.map((r) => [r.shiftId, r]));

    let grossMinor = 0n;
    let discountMinor = 0n;
    let totalTicketsSold = 0;

    const byMovieMap = new Map<
      string,
      {
        movieId: string | null;
        movieTitle: string;
        ticketsSold: number;
        transactions: number;
        minor: bigint;
      }
    >();
    const byShowtimeMap = new Map<
      string,
      {
        showtimeId: string;
        movieTitle: string;
        screenName: string;
        startTime: string;
        ticketsSold: number;
        minor: bigint;
      }
    >();
    const byCashierMap = new Map<
      string,
      {
        employeeId: string | null;
        employeeName: string;
        shifts: Set<string>;
        transactions: number;
        minor: bigint;
      }
    >();
    const byTerminalMap = new Map<
      string,
      {
        terminalId: string | null;
        terminalCode: string;
        terminalName: string;
        transactions: number;
        minor: bigint;
      }
    >();

    for (const b of settledBookings) {
      const m = parseDecimalToMinorUnits(b.totalAmount);
      const dm = parseDecimalToMinorUnits(b.discountAmount);
      const seats = seatsPerBooking.get(b.id) ?? 0;
      grossMinor = addMinorUnits(grossMinor, m);
      discountMinor = addMinorUnits(discountMinor, dm);
      totalTicketsSold += seats;

      const movieKey = b.movieIdSnapshot ?? b.movieTitleSnapshot ?? 'unknown';
      const mv = byMovieMap.get(movieKey) ?? {
        movieId: b.movieIdSnapshot ?? null,
        movieTitle: b.movieTitleSnapshot ?? 'Feature Screening',
        ticketsSold: 0,
        transactions: 0,
        minor: 0n,
      };
      mv.ticketsSold += seats;
      mv.transactions += 1;
      mv.minor = addMinorUnits(mv.minor, m);
      byMovieMap.set(movieKey, mv);

      const st = byShowtimeMap.get(b.showtimeId) ?? {
        showtimeId: b.showtimeId,
        movieTitle: b.movieTitleSnapshot ?? 'Feature Screening',
        screenName: b.screenNameSnapshot ?? 'Screen',
        startTime: (b.showtimeStartSnapshot ?? b.createdAt).toISOString(),
        ticketsSold: 0,
        minor: 0n,
      };
      st.ticketsSold += seats;
      st.minor = addMinorUnits(st.minor, m);
      byShowtimeMap.set(b.showtimeId, st);

      const empKey = b.soldByEmployeeId ?? 'ONLINE';
      const emp = byCashierMap.get(empKey) ?? {
        employeeId: b.soldByEmployeeId ?? null,
        employeeName: userName(b.soldByEmployeeId) ?? 'Online / System',
        shifts: new Set<string>(),
        transactions: 0,
        minor: 0n,
      };
      if (b.cashierShiftId) emp.shifts.add(b.cashierShiftId);
      emp.transactions += 1;
      emp.minor = addMinorUnits(emp.minor, m);
      byCashierMap.set(empKey, emp);

      const termKey = b.terminalId ?? 'ONLINE';
      const termRow = b.terminalId ? termMap.get(b.terminalId) : undefined;
      const tr = byTerminalMap.get(termKey) ?? {
        terminalId: b.terminalId ?? null,
        terminalCode: termRow?.terminalCode ?? 'ONLINE',
        terminalName: termRow?.name ?? 'Online Checkout',
        transactions: 0,
        minor: 0n,
      };
      tr.transactions += 1;
      tr.minor = addMinorUnits(tr.minor, m);
      byTerminalMap.set(termKey, tr);
    }

    const byPaymentMap = new Map<
      string,
      { paymentMethod: string; transactions: number; minor: bigint }
    >();
    for (const p of paymentRows) {
      const m = parseDecimalToMinorUnits(p.amount);
      const pm = byPaymentMap.get(p.paymentMethod) ?? {
        paymentMethod: p.paymentMethod,
        transactions: 0,
        minor: 0n,
      };
      pm.transactions += 1;
      pm.minor = addMinorUnits(pm.minor, m);
      byPaymentMap.set(p.paymentMethod, pm);
    }

    const refundsMinor = refundRows.reduce(
      (acc, r) => addMinorUnits(acc, parseDecimalToMinorUnits(r.amount)),
      0n,
    );

    const reconciliations = shiftRows
      .filter((s) => recByShift.has(s.id))
      .map((s) => {
        const rec = recByShift.get(s.id)!;
        const term = termMap.get(s.terminalId);
        return {
          shiftId: s.id,
          terminalCode: term?.terminalCode ?? null,
          cashierName: userName(s.employeeId),
          openedAt: s.openedAt.toISOString(),
          closedAt: s.closedAt ? s.closedAt.toISOString() : null,
          expectedCash: rec.expectedCash,
          actualCash: rec.actualCash,
          difference: rec.difference,
          status: rec.status as ReconciliationStatusValue,
          approvalStatus: s.approvalStatus as ShiftApprovalStatusValue,
        };
      });

    return {
      branchId: branch.branchId,
      branchName: branch.branchName,
      branchCurrency: branch.branchCurrency,
      fromDate,
      toDate,
      summary: {
        totalGrossSales: formatMinorUnitsToDecimal(grossMinor),
        totalDiscountAmount: formatMinorUnitsToDecimal(discountMinor),
        totalRefundsAmount: formatMinorUnitsToDecimal(refundsMinor),
        totalNetSales: formatMinorUnitsToDecimal(subtractMinorUnits(grossMinor, refundsMinor)),
        totalTransactions: settledBookings.length,
        totalTicketsSold,
      },
      byPaymentMethod: Array.from(byPaymentMap.values()).map((x) => ({
        paymentMethod: x.paymentMethod,
        transactions: x.transactions,
        grossAmount: formatMinorUnitsToDecimal(x.minor),
      })),
      byMovie: Array.from(byMovieMap.values()).map((x) => ({
        movieId: x.movieId,
        movieTitle: x.movieTitle,
        ticketsSold: x.ticketsSold,
        transactions: x.transactions,
        grossAmount: formatMinorUnitsToDecimal(x.minor),
      })),
      byShowtime: Array.from(byShowtimeMap.values()).map((x) => ({
        showtimeId: x.showtimeId,
        movieTitle: x.movieTitle,
        screenName: x.screenName,
        startTime: x.startTime,
        ticketsSold: x.ticketsSold,
        grossAmount: formatMinorUnitsToDecimal(x.minor),
      })),
      byCashier: Array.from(byCashierMap.values()).map((x) => ({
        employeeId: x.employeeId,
        employeeName: x.employeeName,
        shiftsCount: x.shifts.size,
        transactions: x.transactions,
        grossAmount: formatMinorUnitsToDecimal(x.minor),
      })),
      byTerminal: Array.from(byTerminalMap.values()).map((x) => ({
        terminalId: x.terminalId,
        terminalCode: x.terminalCode,
        terminalName: x.terminalName,
        transactions: x.transactions,
        grossAmount: formatMinorUnitsToDecimal(x.minor),
      })),
      reconciliations,
    };
  }

  async exportBranchReportCsv(
    actor: AuthenticatedUserContext,
    query: PosReportsQueryDto,
  ): Promise<{ filename: string; csv: string }> {
    const report = await this.getBranchReports(actor, query);
    const lines: string[] = [
      ['Section', 'Label', 'Count/Tickets', 'Amount', 'Currency', 'Details']
        .map(sanitizeCsvCell)
        .join(','),
      [
        'SUMMARY',
        `Gross Sales (${report.fromDate}..${report.toDate})`,
        report.summary.totalTicketsSold,
        report.summary.totalGrossSales,
        report.branchCurrency,
        `Transactions=${report.summary.totalTransactions}`,
      ]
        .map(sanitizeCsvCell)
        .join(','),
      [
        'SUMMARY',
        'Net Sales',
        report.summary.totalTicketsSold,
        report.summary.totalNetSales,
        report.branchCurrency,
        `Refunds=${report.summary.totalRefundsAmount}`,
      ]
        .map(sanitizeCsvCell)
        .join(','),
    ];

    for (const pm of report.byPaymentMethod) {
      lines.push(
        [
          'PAYMENT_METHOD',
          pm.paymentMethod,
          pm.transactions,
          pm.grossAmount,
          report.branchCurrency,
          '',
        ]
          .map(sanitizeCsvCell)
          .join(','),
      );
    }

    for (const mv of report.byMovie) {
      lines.push(
        [
          'MOVIE',
          mv.movieTitle,
          mv.ticketsSold,
          mv.grossAmount,
          report.branchCurrency,
          `Tx=${mv.transactions}`,
        ]
          .map(sanitizeCsvCell)
          .join(','),
      );
    }

    for (const cs of report.byCashier) {
      lines.push(
        [
          'CASHIER',
          cs.employeeName,
          cs.transactions,
          cs.grossAmount,
          report.branchCurrency,
          `Shifts=${cs.shiftsCount}`,
        ]
          .map(sanitizeCsvCell)
          .join(','),
      );
    }

    for (const rec of report.reconciliations) {
      lines.push(
        [
          'RECONCILIATION',
          `${rec.terminalCode ?? ''} ${rec.cashierName ?? ''}`.trim(),
          rec.status,
          rec.actualCash,
          report.branchCurrency,
          `Expected=${rec.expectedCash}; Diff=${rec.difference}; Approval=${rec.approvalStatus}`,
        ]
          .map(sanitizeCsvCell)
          .join(','),
      );
    }

    return {
      filename: `scenovix-pos-report-${report.fromDate}-to-${report.toDate}.csv`,
      csv: `${lines.join('\n')}\n`,
    };
  }
}
