'use client';

import { BarChart3, Download } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';

import { ApprovalStatusBadge, ReconciliationStatusBadge } from '@/components/pos/pos-status-badges';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { usePosReports } from '@/hooks/use-pos';
import { fetchPosReportsCsv } from '@/lib/api/pos.api';
import { useAuth } from '@/providers/auth-provider';

export default function PosReportsPage() {
  const { accessToken } = useAuth();
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [exportError, setExportError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  const { data, isLoading, error } = usePosReports({
    ...(fromDate ? { fromDate } : {}),
    ...(toDate ? { toDate } : {}),
  });

  const handleExportCsv = async () => {
    setExportError(null);
    setExporting(true);
    try {
      const csv = await fetchPosReportsCsv(accessToken, {
        ...(fromDate ? { fromDate } : {}),
        ...(toDate ? { toDate } : {}),
      });
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `scenovix-pos-report-${data?.fromDate ?? 'today'}.csv`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (err) {
      setExportError(err instanceof Error ? err.message : 'Unable to export CSV report.');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-white">
            <BarChart3 className="h-5 w-5 text-rose-400" />
            Branch POS Sales & Settlement Reports
          </h1>
          <p className="text-sm text-zinc-400">
            Authoritative server-computed sales aggregations strictly scoped to your branch.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Input
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            aria-label="From date"
            className="h-9 w-40 bg-zinc-950 text-xs"
          />
          <Input
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            aria-label="To date"
            className="h-9 w-40 bg-zinc-950 text-xs"
          />
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={handleExportCsv}
            disabled={exporting || !data}
            className="gap-1.5"
          >
            <Download className="h-3.5 w-3.5" />
            {exporting ? 'Exporting...' : 'Export CSV'}
          </Button>
          <Button type="button" size="sm" variant="default" asChild>
            <Link href="/pos/analytics">BI Analytics & Exports</Link>
          </Button>
        </div>
      </div>

      {exportError && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-sm text-rose-200">
          {exportError}
        </div>
      )}

      {isLoading ? (
        <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-8 text-sm text-zinc-400">
          Aggregating branch sales reports...
        </div>
      ) : error || !data ? (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-6 text-sm text-rose-200">
          {error instanceof Error ? error.message : 'Unable to load POS reports.'}
        </div>
      ) : (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-4">
              <p className="text-xs text-zinc-400">Gross Sales</p>
              <p className="mt-1 font-mono text-xl font-bold text-white">
                {data.branchCurrency} {data.summary.totalGrossSales}
              </p>
            </div>
            <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-4">
              <p className="text-xs text-zinc-400">Net Sales (After Refunds)</p>
              <p className="mt-1 font-mono text-xl font-bold text-emerald-300">
                {data.branchCurrency} {data.summary.totalNetSales}
              </p>
            </div>
            <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-4">
              <p className="text-xs text-zinc-400">Tickets Sold</p>
              <p className="mt-1 font-mono text-xl font-bold text-white">
                {data.summary.totalTicketsSold}
              </p>
            </div>
            <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-4">
              <p className="text-xs text-zinc-400">Transactions / Refunds</p>
              <p className="mt-1 font-mono text-xl font-bold text-zinc-200">
                {data.summary.totalTransactions} tx · -{data.summary.totalRefundsAmount}
              </p>
            </div>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <section className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-5">
              <h2 className="mb-3 text-sm font-semibold text-white">By Payment Method</h2>
              <div className="space-y-2 text-xs">
                {data.byPaymentMethod.length === 0 ? (
                  <p className="text-zinc-400">No settled payments in period.</p>
                ) : (
                  data.byPaymentMethod.map((row) => (
                    <div
                      key={row.paymentMethod}
                      className="flex justify-between rounded-lg border border-zinc-800 bg-zinc-950/60 px-3 py-2"
                    >
                      <span>
                        {row.paymentMethod} ({row.transactions} tx)
                      </span>
                      <span className="font-mono text-white">
                        {data.branchCurrency} {row.grossAmount}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </section>

            <section className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-5">
              <h2 className="mb-3 text-sm font-semibold text-white">By Movie</h2>
              <div className="space-y-2 text-xs">
                {data.byMovie.length === 0 ? (
                  <p className="text-zinc-400">No movie ticket sales in period.</p>
                ) : (
                  data.byMovie.map((row) => (
                    <div
                      key={row.movieTitle}
                      className="flex justify-between rounded-lg border border-zinc-800 bg-zinc-950/60 px-3 py-2"
                    >
                      <span>
                        {row.movieTitle} ({row.ticketsSold} tickets)
                      </span>
                      <span className="font-mono text-white">
                        {data.branchCurrency} {row.grossAmount}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </section>

            <section className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-5">
              <h2 className="mb-3 text-sm font-semibold text-white">By Cashier & Terminal</h2>
              <div className="space-y-2 text-xs">
                {data.byCashier.map((c) => (
                  <div
                    key={c.employeeName}
                    className="flex justify-between rounded-lg border border-zinc-800 bg-zinc-950/60 px-3 py-2"
                  >
                    <span>
                      {c.employeeName} ({c.transactions} tx · {c.shiftsCount} shifts)
                    </span>
                    <span className="font-mono text-white">
                      {data.branchCurrency} {c.grossAmount}
                    </span>
                  </div>
                ))}
                {data.byTerminal.map((t) => (
                  <div
                    key={t.terminalCode}
                    className="flex justify-between rounded-lg border border-zinc-800 bg-zinc-950/40 px-3 py-2 text-zinc-300"
                  >
                    <span>
                      Terminal {t.terminalCode} ({t.transactions} tx)
                    </span>
                    <span className="font-mono">
                      {data.branchCurrency} {t.grossAmount}
                    </span>
                  </div>
                ))}
              </div>
            </section>

            <section className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-5">
              <h2 className="mb-3 text-sm font-semibold text-white">Reconciliation Log</h2>
              <div className="space-y-2 text-xs">
                {data.reconciliations.length === 0 ? (
                  <p className="text-zinc-400">No closed reconciliations in range.</p>
                ) : (
                  data.reconciliations.map((rec) => (
                    <div
                      key={rec.shiftId}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-zinc-800 bg-zinc-950/60 px-3 py-2"
                    >
                      <div>
                        <p className="font-medium text-white">
                          {rec.cashierName} · {rec.terminalCode}
                        </p>
                        <p className="text-zinc-400">
                          Exp {rec.expectedCash} · Act {rec.actualCash} · Diff {rec.difference}
                        </p>
                      </div>
                      <div className="flex gap-1">
                        <ReconciliationStatusBadge status={rec.status} />
                        <ApprovalStatusBadge status={rec.approvalStatus} />
                      </div>
                    </div>
                  ))
                )}
              </div>
            </section>
          </div>
        </div>
      )}
    </div>
  );
}
