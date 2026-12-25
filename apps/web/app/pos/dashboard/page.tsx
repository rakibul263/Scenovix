'use client';

import { formatMoney } from '@scenovix/shared';
import { ArrowRight, Banknote, Clock, Film, Receipt, Ticket } from 'lucide-react';
import Link from 'next/link';

import { PosBookingStatusBadge, ShiftStatusBadge } from '@/components/pos/pos-status-badges';
import { Button } from '@/components/ui/button';
import { usePosDashboard } from '@/hooks/use-pos';

export default function PosDashboardPage() {
  const { data, isLoading, error } = usePosDashboard();

  if (isLoading) {
    return (
      <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-8 text-sm text-zinc-400">
        Loading branch POS dashboard...
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-6 text-sm text-rose-200">
        {error instanceof Error ? error.message : 'Unable to load POS dashboard summary.'}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">Branch POS Overview</h1>
          <p className="text-sm text-zinc-400">
            {data.branchName} ({data.branchCode}) · Local Date {data.dateLabel} ·{' '}
            {data.branchTimezone}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {!data.activeShift && (
            <Button asChild variant="outline">
              <Link href="/pos/shifts/open">Open Shift</Link>
            </Button>
          )}
          <Button asChild className="gap-1.5">
            <Link href="/pos/sales/new">
              <Ticket className="h-4 w-4" />
              New Counter Sale
            </Link>
          </Button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-5">
          <p className="text-xs font-medium text-zinc-400">Today Gross Sales</p>
          <p className="mt-2 text-2xl font-bold text-white tabular-nums">
            {formatMoney(data.todayGrossSales, data.branchCurrency)}
          </p>
          <p className="mt-1 text-xs text-zinc-400">
            Cash {formatMoney(data.todayCashSales)} · Card {formatMoney(data.todayCardSales)} · MFS{' '}
            {formatMoney(data.todayMobileSales)}
          </p>
        </div>

        <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-5">
          <p className="text-xs font-medium text-zinc-400">Today Net Sales</p>
          <p className="mt-2 text-2xl font-bold text-emerald-300 tabular-nums">
            {formatMoney(data.todayNetSales, data.branchCurrency)}
          </p>
          <p className="mt-1 text-xs text-zinc-400">
            Refunds: {formatMoney(data.todayRefundsTotal, data.branchCurrency)}
          </p>
        </div>

        <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-5">
          <p className="text-xs font-medium text-zinc-400">Tickets & Transactions</p>
          <p className="mt-2 text-2xl font-bold text-white tabular-nums">
            {data.todayTicketsSold} Tickets
          </p>
          <p className="mt-1 text-xs text-zinc-400">
            {data.todayTransactions} settled transactions · {data.openShiftsCount} open shifts
          </p>
        </div>

        <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-zinc-400">Active Cashier Drawer</p>
            {data.activeShift && <ShiftStatusBadge status={data.activeShift.status} />}
          </div>
          {data.activeShift ? (
            <>
              <p className="mt-2 text-2xl font-bold text-sky-300 tabular-nums">
                {formatMoney(data.activeShift.expectedCashInDrawer, data.activeShift.currency)}
              </p>
              <Link
                href={`/pos/shifts/${data.activeShift.id}`}
                className="mt-1 inline-flex items-center gap-1 text-xs text-rose-300 hover:underline"
              >
                {data.activeShift.terminalCode} · Manage Shift & Close
                <ArrowRight className="h-3 w-3" />
              </Link>
            </>
          ) : (
            <div className="mt-2 space-y-2">
              <p className="text-sm font-medium text-amber-300">No shift currently open</p>
              <Button asChild size="sm" variant="outline" className="h-8 text-xs">
                <Link href="/pos/shifts/open">Open Shift Now</Link>
              </Button>
            </div>
          )}
        </div>
      </div>

      {/* Upcoming Showtimes & Recent Sales */}
      <div className="grid gap-6 xl:grid-cols-2">
        <section className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-base font-semibold text-white">
              <Film className="h-4 w-4 text-rose-400" />
              Upcoming Showtimes
            </h2>
            <Link href="/pos/showtimes" className="text-xs text-rose-300 hover:underline">
              All Showtimes
            </Link>
          </div>
          {data.upcomingShowtimes.length === 0 ? (
            <p className="text-sm text-zinc-400">No upcoming published showtimes in this branch.</p>
          ) : (
            <div className="space-y-2.5">
              {data.upcomingShowtimes.map((st) => (
                <div
                  key={st.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-zinc-800 bg-zinc-950/60 px-4 py-3"
                >
                  <div>
                    <p className="text-sm font-medium text-white">{st.movieTitle}</p>
                    <p className="text-xs text-zinc-400">
                      {st.cinemaName} · {st.screenName} · {new Date(st.startTime).toLocaleString()}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-xs text-emerald-300 tabular-nums">
                      {st.availableSeatCount}/{st.totalSeatCount} avail
                    </span>
                    <Button asChild size="sm" variant="outline" className="h-8 text-xs">
                      <Link href={`/pos/sales/new?showtimeId=${st.id}`}>Sell</Link>
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-base font-semibold text-white">
              <Receipt className="h-4 w-4 text-rose-400" />
              Recent Branch Sales
            </h2>
            <Link href="/pos/sales" className="text-xs text-rose-300 hover:underline">
              View All Sales
            </Link>
          </div>
          {data.recentSales.length === 0 ? (
            <p className="text-sm text-zinc-400">No branch bookings recorded yet today.</p>
          ) : (
            <div className="space-y-2.5">
              {data.recentSales.map((s) => (
                <div
                  key={s.bookingId}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-zinc-800 bg-zinc-950/60 px-4 py-3"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-white">
                        {s.bookingReference}
                      </span>
                      <PosBookingStatusBadge status={s.status} />
                    </div>
                    <p className="mt-0.5 text-xs text-zinc-400">
                      {s.movieTitle} · {s.seatLabels.join(', ')} · {s.paymentMethod ?? 'Pending'}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-xs font-semibold text-white tabular-nums">
                      {formatMoney(s.amountPaid, s.currency)}
                    </span>
                    <Button asChild size="sm" variant="outline" className="h-8 text-xs">
                      <Link href={`/pos/sales/${s.bookingId}`}>Details</Link>
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Quick Actions */}
      <div className="flex flex-wrap gap-3 rounded-xl border border-zinc-800 bg-zinc-900/40 p-4 text-xs text-zinc-300">
        <Link href="/pos/shifts" className="inline-flex items-center gap-1.5 hover:text-white">
          <Clock className="h-3.5 w-3.5 text-rose-400" />
          Manage Cashier Shifts
        </Link>
        <Link
          href="/pos/reconciliation"
          className="inline-flex items-center gap-1.5 hover:text-white"
        >
          <Banknote className="h-3.5 w-3.5 text-rose-400" />
          Cash Reconciliation Queue
        </Link>
      </div>
    </div>
  );
}
