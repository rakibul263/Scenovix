'use client';

import { formatMoney } from '@scenovix/shared';
import { ArrowLeft, Printer } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';

import { PosBookingStatusBadge, PosPaymentStatusBadge } from '@/components/pos/pos-status-badges';
import { Button } from '@/components/ui/button';
import { usePosSaleDetail } from '@/hooks/use-pos';

export default function PosBookingLookupDetailPage() {
  const params = useParams<{ bookingId: string }>();
  const { data: booking, isLoading, error } = usePosSaleDetail(params.bookingId);

  if (isLoading) {
    return (
      <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-8 text-sm text-zinc-400">
        Loading branch booking record...
      </div>
    );
  }

  if (error || !booking) {
    return (
      <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-6 text-sm text-rose-200">
        {error instanceof Error ? error.message : 'Unable to load booking.'}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <Link
            href="/pos/bookings"
            className="inline-flex items-center gap-1 text-xs text-zinc-400 hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Booking Lookup
          </Link>
          <div className="flex items-center gap-3">
            <h1 className="font-mono text-2xl font-bold text-white">{booking.bookingReference}</h1>
            <PosBookingStatusBadge status={booking.status} />
            <PosPaymentStatusBadge status={booking.paymentStatus} />
          </div>
          <p className="text-xs text-zinc-400">
            Channel: {booking.channel} · Guest: {booking.customerNameSnapshot ?? 'Guest'}
          </p>
        </div>

        <div className="flex gap-2">
          <Button asChild variant="outline">
            <Link href={`/pos/sales/${booking.id}`}>Manage / Refund</Link>
          </Button>
          <Button asChild className="gap-1.5">
            <Link href={`/pos/receipts?bookingId=${booking.id}`}>
              <Printer className="h-4 w-4" />
              Receipt View
            </Link>
          </Button>
        </div>
      </div>

      <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-5 text-sm">
        <p className="font-semibold text-white">{booking.movieTitle}</p>
        <p className="mt-1 text-xs text-zinc-400">
          {booking.cinemaName} · {booking.screenName} ·{' '}
          {new Date(booking.showtimeStart).toLocaleString()}
        </p>
        <p className="mt-3 text-xs text-zinc-300">
          Seats: <span className="font-semibold text-white">{booking.seatLabels.join(', ')}</span> ·
          Total:{' '}
          <span className="font-semibold text-white">
            {formatMoney(booking.totalAmount, booking.currency)}
          </span>
        </p>
      </div>
    </div>
  );
}
