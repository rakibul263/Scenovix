'use client';

import { formatMoney, PermissionCode } from '@scenovix/shared';
import { Clock, PlusCircle } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';

import {
  ApprovalStatusBadge,
  ReconciliationStatusBadge,
  ShiftStatusBadge,
} from '@/components/pos/pos-status-badges';
import { Button } from '@/components/ui/button';
import { usePosActiveShift, usePosShiftsList } from '@/hooks/use-pos';
import { useAuth } from '@/providers/auth-provider';

export default function PosShiftsPage() {
  const { user } = useAuth();
  const [statusFilter, setStatusFilter] = useState('');
  const activeQuery = usePosActiveShift();
  const listQuery = usePosShiftsList({
    page: 1,
    limit: 25,
    ...(statusFilter ? { status: statusFilter } : {}),
  });

  const canOpen = user?.permissions.includes(PermissionCode.PosShiftsOpen) ?? false;
  const activeShift = activeQuery.data?.shift ?? null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white">Cashier Shifts</h1>
          <p className="text-sm text-zinc-400">
            Track drawer opening floats, cash adjustments, sales totals, and closing
            reconciliations.
          </p>
        </div>
        {activeShift ? (
          <Button asChild variant="outline">
            <Link href={`/pos/shifts/${activeShift.id}`}>Manage Active Shift</Link>
          </Button>
        ) : (
          canOpen && (
            <Button asChild className="gap-1.5">
              <Link href="/pos/shifts/open">
                <PlusCircle className="h-4 w-4" />
                Open New Shift
              </Link>
            </Button>
          )
        )}
      </div>

      {activeShift && (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-5">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Clock className="h-4 w-4 text-emerald-300" />
              <span className="text-sm font-semibold text-white">
                Active Shift · {activeShift.terminalCode} ({activeShift.terminalName})
              </span>
              <ShiftStatusBadge status={activeShift.status} />
            </div>
            <p className="text-xs text-zinc-300 tabular-nums">
              Opening {formatMoney(activeShift.openingCashBalance, activeShift.currency)} · Cash
              Sales {formatMoney(activeShift.cashSalesTotal, activeShift.currency)} · Expected
              Drawer{' '}
              <span className="font-semibold text-white">
                {formatMoney(activeShift.expectedCashInDrawer, activeShift.currency)}
              </span>
            </p>
          </div>
          <Button asChild size="sm">
            <Link href={`/pos/shifts/${activeShift.id}`}>Drawer & Close Shift</Link>
          </Button>
        </div>
      )}

      <div className="flex items-center gap-3">
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="h-9 rounded-md border border-zinc-700 bg-zinc-950 px-3 text-xs text-white"
          aria-label="Filter shifts by status"
        >
          <option value="">All Shift Statuses</option>
          <option value="OPEN">Open</option>
          <option value="CLOSED">Closed</option>
          <option value="RECONCILED">Reconciled</option>
        </select>
      </div>

      <div className="overflow-x-auto rounded-xl border border-zinc-800 bg-zinc-900/60">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-zinc-800 text-zinc-400">
            <tr>
              <th className="px-4 py-3 font-medium">Cashier & Terminal</th>
              <th className="px-4 py-3 font-medium">Opened</th>
              <th className="px-4 py-3 font-medium">Expected Drawer</th>
              <th className="px-4 py-3 font-medium">Counted / Variance</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 text-right font-medium">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-800/80">
            {listQuery.isLoading ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-zinc-400">
                  Loading branch shifts...
                </td>
              </tr>
            ) : !listQuery.data || listQuery.data.items.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-zinc-400">
                  No shifts recorded yet in this branch.
                </td>
              </tr>
            ) : (
              listQuery.data.items.map((shift) => (
                <tr key={shift.id} className="hover:bg-zinc-900/90">
                  <td className="px-4 py-3">
                    <p className="font-medium text-white">{shift.employeeName}</p>
                    <p className="text-[11px] text-zinc-400">
                      {shift.terminalCode} · {shift.transactionCount} tx
                    </p>
                  </td>
                  <td className="px-4 py-3 text-zinc-300">
                    {new Date(shift.openedAt).toLocaleString()}
                  </td>
                  <td className="px-4 py-3 font-mono text-zinc-100 tabular-nums">
                    {formatMoney(shift.expectedCashInDrawer, shift.currency)}
                  </td>
                  <td className="px-4 py-3 tabular-nums">
                    {shift.reconciliation ? (
                      <div className="space-y-1">
                        <span className="font-mono text-white">
                          {formatMoney(shift.reconciliation.actualCash, shift.currency)} (Diff{' '}
                          {formatMoney(shift.reconciliation.difference, shift.currency)})
                        </span>
                        <div>
                          <ReconciliationStatusBadge status={shift.reconciliation.status} />
                        </div>
                      </div>
                    ) : (
                      <span className="text-zinc-500">—</span>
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
                      <Link href={`/pos/shifts/${shift.id}`}>Open</Link>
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
