'use client';

import { formatMoney } from '@scenovix/shared';
import { Scale } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';

import {
  ApprovalStatusBadge,
  ReconciliationStatusBadge,
  ShiftStatusBadge,
} from '@/components/pos/pos-status-badges';
import { Button } from '@/components/ui/button';
import { usePosShiftsList } from '@/hooks/use-pos';

export default function PosReconciliationPage() {
  const [approvalFilter, setApprovalFilter] = useState('');
  const { data, isLoading } = usePosShiftsList({
    page: 1,
    limit: 30,
    ...(approvalFilter ? { approvalStatus: approvalFilter } : {}),
  });

  const reconciledOrClosed = (data?.items ?? []).filter((s) => s.status !== 'OPEN');

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-white">
            <Scale className="h-5 w-5 text-rose-400" />
            Cash Drawer Reconciliation Queue
          </h1>
          <p className="text-sm text-zinc-400">
            Review closed cashier shifts, inspect cash variances, and approve or reject
            discrepancies.
          </p>
        </div>

        <select
          value={approvalFilter}
          onChange={(e) => setApprovalFilter(e.target.value)}
          className="h-10 rounded-md border border-zinc-700 bg-zinc-950 px-3 text-xs text-white"
          aria-label="Filter by approval status"
        >
          <option value="">All Approval States</option>
          <option value="PENDING_APPROVAL">Pending Supervisor Approval</option>
          <option value="APPROVED">Approved</option>
          <option value="REJECTED">Rejected</option>
          <option value="NOT_REQUIRED">Auto-Balanced</option>
        </select>
      </div>

      <div className="overflow-x-auto rounded-xl border border-zinc-800 bg-zinc-900/60">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-zinc-800 text-zinc-400">
            <tr>
              <th className="px-4 py-3 font-medium">Cashier & Terminal</th>
              <th className="px-4 py-3 font-medium">Expected</th>
              <th className="px-4 py-3 font-medium">Actual</th>
              <th className="px-4 py-3 font-medium">Variance</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 text-right font-medium">Review</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-800/80">
            {isLoading ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-zinc-400">
                  Loading reconciliation records...
                </td>
              </tr>
            ) : reconciledOrClosed.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-zinc-400">
                  No closed or reconciled shifts match this filter.
                </td>
              </tr>
            ) : (
              reconciledOrClosed.map((shift) => (
                <tr key={shift.id} className="hover:bg-zinc-900/90">
                  <td className="px-4 py-3">
                    <p className="font-medium text-white">{shift.employeeName}</p>
                    <p className="text-[11px] text-zinc-400">
                      {shift.terminalCode} · Closed{' '}
                      {shift.closedAt ? new Date(shift.closedAt).toLocaleString() : '—'}
                    </p>
                  </td>
                  <td className="px-4 py-3 font-mono text-zinc-200 tabular-nums">
                    {formatMoney(
                      shift.reconciliation?.expectedCash ?? shift.expectedCashInDrawer,
                      shift.currency,
                    )}
                  </td>
                  <td className="px-4 py-3 font-mono text-zinc-200 tabular-nums">
                    {formatMoney(
                      shift.reconciliation?.actualCash ?? shift.closingCashBalance ?? '0',
                      shift.currency,
                    )}
                  </td>
                  <td className="px-4 py-3">
                    {shift.reconciliation ? (
                      <div className="space-y-1">
                        <span className="font-mono font-semibold text-white">
                          {formatMoney(shift.reconciliation.difference, shift.currency)}
                        </span>
                        <div>
                          <ReconciliationStatusBadge status={shift.reconciliation.status} />
                        </div>
                      </div>
                    ) : (
                      '—'
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-col gap-1">
                      <ShiftStatusBadge status={shift.status} />
                      <ApprovalStatusBadge status={shift.approvalStatus} />
                    </div>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Button asChild size="sm" variant="outline" className="h-7 px-2.5 text-[11px]">
                      <Link href={`/pos/shifts/${shift.id}`}>Review & Approve</Link>
                    </Button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
