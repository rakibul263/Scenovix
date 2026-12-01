'use client';

import { PermissionCode } from '@scenovix/shared';
import { ArrowLeft, Printer, RotateCcw, XCircle } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState } from 'react';

import { PosBookingStatusBadge, PosPaymentStatusBadge } from '@/components/pos/pos-status-badges';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { usePosMutations, usePosSaleDetail } from '@/hooks/use-pos';
import { useAuth } from '@/providers/auth-provider';

export default function PosSaleDetailPage() {
  const params = useParams<{ saleId: string }>();
  const bookingId = params.saleId;
  const { user } = useAuth();
  const { data: sale, isLoading, error } = usePosSaleDetail(bookingId);
  const { cancelPendingSale, refundSale, verifySalePayment } = usePosMutations();

  const [refundReason, setRefundReason] = useState('');
  const [refundAmount, setRefundAmount] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  const canRefund = user?.permissions.includes(PermissionCode.PosRefundsCreate) ?? false;
  const canCancel = user?.permissions.includes(PermissionCode.PosSalesCancel) ?? false;

  if (isLoading) {
    return (
      <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-8 text-sm text-zinc-400">
        Loading sale details...
      </div>
    );
  }

  if (error || !sale) {
    return (
      <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-6 text-sm text-rose-200">
        {error instanceof Error ? error.message : 'Unable to load sale details.'}
      </div>
    );
  }

  const handleCancelPending = async () => {
    setActionError(null);
    setActionSuccess(null);
    try {
      await cancelPendingSale.mutateAsync({
        bookingId: sale.id,
        reason: 'Cancelled at branch POS counter prior to payment.',
      });
      setActionSuccess('Pending booking cancelled and seats restored to AVAILABLE inventory.');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to cancel pending booking.');
    }
  };

  const handleRefund = async () => {
    if (!refundReason.trim()) return;
    setActionError(null);
    setActionSuccess(null);
    try {
      const refunded = await refundSale.mutateAsync({
        bookingId: sale.id,
        reason: refundReason.trim(),
        ...(refundAmount.trim() ? { amount: refundAmount.trim() } : {}),
        idempotencyKey: crypto.randomUUID(),
      });
      setActionSuccess(`Refund ${refunded.status}: ${refunded.currency} ${refunded.amount}.`);
      setRefundReason('');
      setRefundAmount('');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to process refund.');
    }
  };

  const handleVerifyPending = async () => {
    setActionError(null);
    setActionSuccess(null);
    try {
      const res = await verifySalePayment.mutateAsync({
        bookingId: sale.id,
        simulatedOutcome: 'SUCCESS',
      });
      setActionSuccess(res.verification.message);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to verify payment.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <Link
            href="/pos/sales"
            className="inline-flex items-center gap-1 text-xs text-zinc-400 hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Counter Sales
          </Link>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="font-mono text-2xl font-bold text-white">{sale.bookingReference}</h1>
            <PosBookingStatusBadge status={sale.status} />
            <PosPaymentStatusBadge status={sale.paymentStatus} />
          </div>
          <p className="text-xs text-zinc-400">
            Receipt {sale.receiptNumber ?? 'Pending'} · Channel: {sale.channel} · Created{' '}
            {new Date(sale.createdAt).toLocaleString()}
          </p>
        </div>
        <Button asChild className="gap-1.5">
          <Link href={`/pos/receipts?bookingId=${sale.id}`}>
            <Printer className="h-4 w-4" />
            Open Receipt & Print
          </Link>
        </Button>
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

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-4 rounded-xl border border-zinc-800 bg-zinc-900/60 p-5 lg:col-span-2">
          <h2 className="text-base font-semibold text-white">Screening & Seats</h2>
          <p className="text-sm font-medium text-zinc-200">{sale.movieTitle}</p>
          <p className="text-xs text-zinc-400">
            {sale.cinemaName} · {sale.screenName} · {new Date(sale.showtimeStart).toLocaleString()}
          </p>

          <div className="divide-y divide-zinc-800 rounded-lg border border-zinc-800 bg-zinc-950/60 text-xs">
            {sale.seats.map((seat) => (
              <div key={seat.id} className="flex items-center justify-between px-4 py-2.5">
                <div>
                  <span className="font-semibold text-white">Seat {seat.seatLabel}</span>
                  <span className="ml-2 text-zinc-400">
                    ({seat.categoryName} · {seat.sectionName ?? 'Main'})
                  </span>
                </div>
                <span className="font-mono text-zinc-200">
                  {seat.currency} {seat.ticketPrice}
                </span>
              </div>
            ))}
          </div>

          <div className="space-y-1.5 border-t border-zinc-800 pt-3 text-xs tabular-nums">
            <div className="flex justify-between text-zinc-400">
              <span>Subtotal</span>
              <span>
                {sale.currency} {sale.subtotal}
              </span>
            </div>
            <div className="flex justify-between text-zinc-400">
              <span>Discount</span>
              <span>
                -{sale.currency} {sale.discountAmount}
              </span>
            </div>
            <div className="flex justify-between text-zinc-400">
              <span>Fees & Tax</span>
              <span>
                {sale.currency}{' '}
                {(Number(sale.serviceFeeAmount) + Number(sale.taxAmount)).toFixed(2)}
              </span>
            </div>
            <div className="flex justify-between text-sm font-bold text-white">
              <span>Total Amount</span>
              <span>
                {sale.currency} {sale.totalAmount}
              </span>
            </div>
          </div>
        </div>

        <div className="space-y-4 rounded-xl border border-zinc-800 bg-zinc-900/60 p-5">
          <h2 className="text-base font-semibold text-white">Payment & Controls</h2>
          <div className="space-y-2 text-xs text-zinc-300">
            <p>
              Guest:{' '}
              <span className="text-white">{sale.customerNameSnapshot ?? 'Walk-in Guest'}</span>
            </p>
            {sale.customerPhoneSnapshot && <p>Phone: {sale.customerPhoneSnapshot}</p>}
            {sale.payments[0] && (
              <p>
                Latest Payment: {sale.payments[0].paymentMethod} ({sale.payments[0].status}) · Ref{' '}
                <span className="font-mono">{sale.payments[0].providerReference}</span>
              </p>
            )}
          </div>

          {sale.status === 'PENDING' && (
            <div className="space-y-2 border-t border-zinc-800 pt-3">
              <Button
                type="button"
                size="sm"
                className="w-full"
                onClick={handleVerifyPending}
                disabled={verifySalePayment.isPending}
              >
                Verify Pending Payment (Sandbox)
              </Button>
              {canCancel && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="w-full gap-1.5 border-rose-500/40 text-rose-200 hover:bg-rose-950/50"
                  onClick={handleCancelPending}
                  disabled={cancelPendingSale.isPending}
                >
                  <XCircle className="h-3.5 w-3.5" />
                  Cancel Unpaid Booking & Release Seats
                </Button>
              )}
            </div>
          )}

          {canRefund && (sale.status === 'CONFIRMED' || sale.status === 'PARTIALLY_REFUNDED') && (
            <div className="space-y-3 border-t border-zinc-800 pt-4">
              <p className="text-xs font-semibold text-white">Issue Branch Refund</p>
              <div>
                <Label htmlFor="refund-reason" className="text-[11px] text-zinc-400">
                  Refund Reason (required)
                </Label>
                <Input
                  id="refund-reason"
                  value={refundReason}
                  onChange={(e) => setRefundReason(e.target.value)}
                  placeholder="Customer requested refund before showtime"
                  className="mt-1 h-9 bg-zinc-950 text-xs"
                />
              </div>
              <div>
                <Label htmlFor="refund-amount" className="text-[11px] text-zinc-400">
                  Partial Amount (leave empty for full refund)
                </Label>
                <Input
                  id="refund-amount"
                  value={refundAmount}
                  onChange={(e) => setRefundAmount(e.target.value)}
                  placeholder={sale.totalAmount}
                  className="mt-1 h-9 bg-zinc-950 font-mono text-xs"
                />
              </div>
              <Button
                type="button"
                size="sm"
                variant="destructive"
                className="w-full gap-1.5"
                onClick={handleRefund}
                disabled={refundSale.isPending || refundReason.trim().length < 3}
              >
                <RotateCcw className="h-3.5 w-3.5" />
                {refundSale.isPending ? 'Processing Refund...' : 'Process Refund'}
              </Button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
