'use client';

import {
  formatMinorUnitsToDecimal,
  formatMoney,
  parseDecimalToMinorUnits,
  PermissionCode,
  subtractMinorUnits,
} from '@scenovix/shared';
import { ArrowLeft, CheckCircle2, DollarSign, ShieldCheck, XCircle } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { type FormEvent, useMemo, useState } from 'react';

import {
  ApprovalStatusBadge,
  ReconciliationStatusBadge,
  ShiftStatusBadge,
} from '@/components/pos/pos-status-badges';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { usePosMutations, usePosShiftDetail } from '@/hooks/use-pos';
import { useAuth } from '@/providers/auth-provider';

export default function PosShiftDetailPage() {
  const params = useParams<{ shiftId: string }>();
  const { user } = useAuth();
  const { data: shift, isLoading, error } = usePosShiftDetail(params.shiftId);
  const { addCashAdjustment, closeShift, approveShift } = usePosMutations();

  const [adjType, setAdjType] = useState<'PAID_IN' | 'PAID_OUT' | 'SAFE_DROP'>('SAFE_DROP');
  const [adjAmount, setAdjAmount] = useState('');
  const [adjReason, setAdjReason] = useState('');

  const [actualCashCount, setActualCashCount] = useState('');
  const [closingNotes, setClosingNotes] = useState('');
  const [approvalNotes, setApprovalNotes] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  const canClose = user?.permissions.includes(PermissionCode.PosShiftsClose) ?? false;
  const canApprove = user?.permissions.includes(PermissionCode.PosShiftsApprove) ?? false;
  const isDifferentUser = Boolean(user && shift && user.id !== shift.employeeId);

  const liveVariancePreview = useMemo(() => {
    if (!shift || !actualCashCount.trim()) return null;
    try {
      const exp = parseDecimalToMinorUnits(shift.expectedCashInDrawer);
      const act = parseDecimalToMinorUnits(actualCashCount.trim());
      const diff = subtractMinorUnits(act, exp);
      return {
        formatted: formatMinorUnitsToDecimal(diff),
        status: diff === 0n ? 'BALANCED' : diff > 0n ? 'OVER' : 'SHORT',
      };
    } catch {
      return null;
    }
  }, [actualCashCount, shift]);

  if (isLoading) {
    return (
      <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-8 text-sm text-zinc-400">
        Loading shift summary...
      </div>
    );
  }

  if (error || !shift) {
    return (
      <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-6 text-sm text-rose-200">
        {error instanceof Error ? error.message : 'Unable to load cashier shift.'}
      </div>
    );
  }

  const handleAddAdjustment = async (e: FormEvent) => {
    e.preventDefault();
    setActionError(null);
    setActionSuccess(null);
    try {
      await addCashAdjustment.mutateAsync({
        shiftId: shift.id,
        input: {
          adjustmentType: adjType,
          amount: adjAmount.trim(),
          reason: adjReason.trim(),
        },
      });
      setAdjAmount('');
      setAdjReason('');
      setActionSuccess('Cash drawer adjustment recorded.');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to record adjustment.');
    }
  };

  const handleCloseShift = async (e: FormEvent) => {
    e.preventDefault();
    setActionError(null);
    setActionSuccess(null);
    try {
      const closed = await closeShift.mutateAsync({
        shiftId: shift.id,
        input: {
          closingCashBalance: actualCashCount.trim(),
          ...(closingNotes.trim() ? { closingNotes: closingNotes.trim() } : {}),
        },
      });
      setActionSuccess(
        closed.reconciliation?.status === 'BALANCED'
          ? 'Shift closed and auto-reconciled with zero variance.'
          : `Shift closed with variance (${formatMoney(closed.reconciliation?.difference ?? '0', closed.currency)}). Sent for supervisor approval.`,
      );
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to close shift.');
    }
  };

  const handleApproval = async (decision: 'APPROVED' | 'REJECTED') => {
    setActionError(null);
    setActionSuccess(null);
    try {
      await approveShift.mutateAsync({
        shiftId: shift.id,
        input: {
          decision,
          ...(approvalNotes.trim() ? { notes: approvalNotes.trim() } : {}),
        },
      });
      setActionSuccess(`Shift variance marked ${decision}.`);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to submit approval decision.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <Link
            href="/pos/shifts"
            className="inline-flex items-center gap-1 text-xs text-zinc-400 hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Shifts
          </Link>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-bold text-white">
              Shift · {shift.terminalCode} ({shift.employeeName})
            </h1>
            <ShiftStatusBadge status={shift.status} />
            <ApprovalStatusBadge status={shift.approvalStatus} />
          </div>
          <p className="text-xs text-zinc-400">
            Opened {new Date(shift.openedAt).toLocaleString()}
            {shift.closedAt ? ` · Closed ${new Date(shift.closedAt).toLocaleString()}` : ''}
          </p>
        </div>
        {shift.status === 'OPEN' && (
          <Button asChild>
            <Link href="/pos/sales/new">Counter Sale Desk</Link>
          </Button>
        )}
      </div>

      {actionError && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-sm text-rose-200">
          {actionError}
        </div>
      )}
      {actionSuccess && (
        <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3 text-sm text-emerald-200">
          {actionSuccess}
        </div>
      )}

      {/* Drawer Summary */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-4">
          <p className="text-xs text-zinc-400">Opening Float</p>
          <p className="mt-1 font-mono text-xl font-bold text-white">
            {formatMoney(shift.openingCashBalance, shift.currency)}
          </p>
        </div>
        <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-4">
          <p className="text-xs text-zinc-400">Cash Sales / Cash Refunds</p>
          <p className="mt-1 font-mono text-xl font-bold text-emerald-300">
            +{formatMoney(shift.cashSalesTotal, shift.currency)} / -
            {formatMoney(shift.cashRefundsTotal, shift.currency)}
          </p>
        </div>
        <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-4">
          <p className="text-xs text-zinc-400">Non-Cash (Card + MFS + Other)</p>
          <p className="mt-1 font-mono text-xl font-bold text-zinc-200">
            {formatMoney(
              Number(shift.cardSalesTotal) +
                Number(shift.mobileSalesTotal) +
                Number(shift.otherSalesTotal),
              shift.currency,
            )}
          </p>
        </div>
        <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-4">
          <p className="text-xs text-zinc-400">Expected Cash in Drawer</p>
          <p className="mt-1 font-mono text-xl font-bold text-sky-300">
            {formatMoney(shift.expectedCashInDrawer, shift.currency)}
          </p>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Cash Adjustments */}
        <section className="space-y-4 rounded-xl border border-zinc-800 bg-zinc-900/60 p-5">
          <h2 className="flex items-center gap-2 text-base font-semibold text-white">
            <DollarSign className="h-4 w-4 text-rose-400" />
            Drawer Cash Adjustments ({shift.cashAdjustmentsTotal})
          </h2>

          {shift.adjustments.length === 0 ? (
            <p className="text-xs text-zinc-400">No paid-in, paid-out, or safe-drop entries yet.</p>
          ) : (
            <div className="space-y-2 text-xs">
              {shift.adjustments.map((adj) => (
                <div
                  key={adj.id}
                  className="flex items-center justify-between rounded-lg border border-zinc-800 bg-zinc-950/60 px-3 py-2"
                >
                  <div>
                    <span className="font-semibold text-white">{adj.adjustmentType}</span>
                    <span className="ml-2 text-zinc-400">{adj.reason}</span>
                  </div>
                  <span className="font-mono text-zinc-200">
                    {formatMoney(adj.signedAmount, adj.currency)}
                  </span>
                </div>
              ))}
            </div>
          )}

          {shift.status === 'OPEN' && (
            <form
              onSubmit={handleAddAdjustment}
              className="space-y-3 border-t border-zinc-800 pt-4"
            >
              <div className="grid gap-3 sm:grid-cols-2">
                <select
                  value={adjType}
                  onChange={(e) =>
                    setAdjType(e.target.value as 'PAID_IN' | 'PAID_OUT' | 'SAFE_DROP')
                  }
                  className="h-9 rounded-md border border-zinc-700 bg-zinc-950 px-3 text-xs text-white"
                  aria-label="Adjustment type"
                >
                  <option value="PAID_IN">Paid In (+ Cash)</option>
                  <option value="PAID_OUT">Paid Out (- Cash)</option>
                  <option value="SAFE_DROP">Safe Drop (- Cash)</option>
                </select>
                <Input
                  value={adjAmount}
                  onChange={(e) => setAdjAmount(e.target.value)}
                  placeholder="Amount (e.g. 25.00)"
                  required
                  className="h-9 bg-zinc-950 font-mono text-xs"
                />
              </div>
              <Input
                value={adjReason}
                onChange={(e) => setAdjReason(e.target.value)}
                placeholder="Reason (e.g. Safe cash drop envelope #2)"
                required
                className="h-9 bg-zinc-950 text-xs"
              />
              <Button
                type="submit"
                size="sm"
                variant="outline"
                disabled={addCashAdjustment.isPending}
              >
                Record Cash Adjustment
              </Button>
            </form>
          )}
        </section>

        {/* Close Shift OR Reconciliation / Supervisor Approval */}
        <section className="space-y-4 rounded-xl border border-zinc-800 bg-zinc-900/60 p-5">
          {shift.status === 'OPEN' && canClose ? (
            <form onSubmit={handleCloseShift} className="space-y-4">
              <h2 className="text-base font-semibold text-white">Close Shift & Reconcile Drawer</h2>
              <div className="space-y-1.5">
                <Label htmlFor="closing-cash-count">Actual Counted Cash ({shift.currency})</Label>
                <Input
                  id="closing-cash-count"
                  value={actualCashCount}
                  onChange={(e) => setActualCashCount(e.target.value)}
                  placeholder={shift.expectedCashInDrawer}
                  required
                  className="bg-zinc-950 font-mono"
                />
              </div>
              {liveVariancePreview && (
                <div className="flex items-center justify-between rounded-lg border border-zinc-800 bg-zinc-950/60 px-3 py-2 text-xs">
                  <span>Estimated Variance ({liveVariancePreview.status}):</span>
                  <span className="font-mono font-bold text-white">
                    {formatMoney(liveVariancePreview.formatted, shift.currency)}
                  </span>
                </div>
              )}
              <div className="space-y-1.5">
                <Label htmlFor="closing-notes">Closing Notes (optional)</Label>
                <Input
                  id="closing-notes"
                  value={closingNotes}
                  onChange={(e) => setClosingNotes(e.target.value)}
                  placeholder="End of shift drawer verification"
                  className="bg-zinc-950"
                />
              </div>
              <Button type="submit" className="w-full" disabled={closeShift.isPending}>
                {closeShift.isPending ? 'Closing Shift...' : 'Close Shift & Submit Reconciliation'}
              </Button>
            </form>
          ) : shift.reconciliation ? (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="flex items-center gap-2 text-base font-semibold text-white">
                  <ShieldCheck className="h-4 w-4 text-rose-400" />
                  Shift Reconciliation Result
                </h2>
                <ReconciliationStatusBadge status={shift.reconciliation.status} />
              </div>
              <div className="space-y-2 rounded-lg border border-zinc-800 bg-zinc-950/60 p-4 text-xs tabular-nums">
                <div className="flex justify-between">
                  <span className="text-zinc-400">Expected Cash</span>
                  <span className="font-mono text-white">
                    {formatMoney(shift.reconciliation.expectedCash, shift.currency)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-zinc-400">Actual Cash Counted</span>
                  <span className="font-mono text-white">
                    {formatMoney(shift.reconciliation.actualCash, shift.currency)}
                  </span>
                </div>
                <div className="flex justify-between border-t border-zinc-800 pt-2 font-semibold">
                  <span>Variance</span>
                  <span className="font-mono text-white">
                    {formatMoney(shift.reconciliation.difference, shift.currency)}
                  </span>
                </div>
              </div>

              {canApprove && shift.approvalStatus === 'PENDING_APPROVAL' && (
                <div className="space-y-3 border-t border-zinc-800 pt-3">
                  {!isDifferentUser ? (
                    <p className="text-xs text-amber-300">
                      Self-approval forbidden: another branch supervisor or manager must review this
                      cash variance.
                    </p>
                  ) : (
                    <>
                      <Input
                        value={approvalNotes}
                        onChange={(e) => setApprovalNotes(e.target.value)}
                        placeholder="Supervisor review notes..."
                        className="h-9 bg-zinc-950 text-xs"
                      />
                      <div className="flex gap-2">
                        <Button
                          type="button"
                          size="sm"
                          className="flex-1 gap-1.5"
                          onClick={() => handleApproval('APPROVED')}
                          disabled={approveShift.isPending}
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Approve Variance
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="destructive"
                          className="flex-1 gap-1.5"
                          onClick={() => handleApproval('REJECTED')}
                          disabled={approveShift.isPending}
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          Reject
                        </Button>
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>
          ) : (
            <p className="text-sm text-zinc-400">
              Shift is closed without cash reconciliation details.
            </p>
          )}
        </section>
      </div>
    </div>
  );
}
