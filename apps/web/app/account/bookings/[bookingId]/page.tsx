'use client';

import { formatMoney } from '@scenovix/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  ArrowLeft,
  CalendarClock,
  CreditCard,
  History,
  MapPin,
  RotateCcw,
  ShieldAlert,
  Ticket,
} from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState } from 'react';

import {
  BookingStatusBadge,
  PaymentStatusBadge,
  RefundStatusBadge,
} from '@/components/checkout/booking-status-badge';
import { CustomerAccountShell } from '@/components/customer/customer-account-shell';
import { DigitalTicketCard } from '@/components/tickets/digital-ticket-card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { useToast } from '@/components/ui/toast';
import { useCustomerBookingDetail } from '@/hooks/use-customer-bookings';
import { useCustomerBookingTickets } from '@/hooks/use-tickets';
import { cancelUnpaidBooking, requestBookingRefund } from '@/lib/api/customer-bookings.api';
import { ApiClientError } from '@/lib/api-client';
import { useAuth } from '@/providers/auth-provider';

function formatDateTime(iso: string, tz: string): string {
  try {
    return new Intl.DateTimeFormat('en-US', {
      timeZone: tz || 'UTC',
      weekday: 'short',
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export default function CustomerBookingDetailPage() {
  const params = useParams<{ bookingId: string }>();
  const bookingId = typeof params?.bookingId === 'string' ? params.bookingId : '';
  const queryClient = useQueryClient();
  const { accessToken } = useAuth();
  const { toast } = useToast();

  const detailQuery = useCustomerBookingDetail(bookingId);
  const booking = detailQuery.data;
  const bookingTicketsQuery = useCustomerBookingTickets(
    bookingId,
    Boolean(booking && booking.status !== 'PENDING'),
  );

  const [refundReason, setRefundReason] = useState('');
  const [confirmRefundOpen, setConfirmRefundOpen] = useState(false);

  const cancelMutation = useMutation({
    mutationFn: () =>
      cancelUnpaidBooking({
        bookingId,
        reason: 'Cancelled by customer from booking details page.',
        accessToken,
      }),
    onSuccess: (updated) => {
      queryClient.setQueryData(['customer', 'booking-detail', bookingId], updated);
      void queryClient.invalidateQueries({ queryKey: ['customer', 'bookings'] });
      toast({
        variant: 'success',
        title: 'Booking cancelled',
        description: 'Held seats were released cleanly.',
      });
    },
    onError: (err) => {
      toast({
        variant: 'error',
        title: 'Cancellation blocked',
        description: err instanceof ApiClientError ? err.message : 'Unable to cancel booking.',
      });
    },
  });

  const refundMutation = useMutation({
    mutationFn: () =>
      requestBookingRefund({
        bookingId,
        reason: refundReason.trim() || 'Customer cancellation within policy window.',
        accessToken,
        idempotencyKey: `cust-rfnd-${bookingId}-${Date.now()}`,
      }),
    onSuccess: () => {
      setConfirmRefundOpen(false);
      setRefundReason('');
      void detailQuery.refetch();
      void bookingTicketsQuery.refetch();
      void queryClient.invalidateQueries({ queryKey: ['customer', 'bookings'] });
      void queryClient.invalidateQueries({ queryKey: ['customer', 'tickets'] });
      toast({
        variant: 'success',
        title: 'Refund update recorded',
        description: 'Review your refund status in the section below.',
      });
    },
    onError: (err) => {
      toast({
        variant: 'error',
        title: 'Refund request unavailable',
        description: err instanceof ApiClientError ? err.message : 'Refund failed.',
      });
    },
  });

  return (
    <CustomerAccountShell
      title={booking ? `Booking ${booking.bookingReference}` : 'Booking Details'}
      description="Immutable reservation record, payment verification history, and status timeline."
    >
      <div className="space-y-6">
        <Button type="button" variant="ghost" size="xs" asChild>
          <Link href="/account/bookings">
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Back to My Bookings
          </Link>
        </Button>

        {detailQuery.isLoading ? (
          <div className="bg-muted/60 h-64 animate-pulse rounded-xl" />
        ) : detailQuery.isError || !booking ? (
          <Card>
            <CardContent className="flex flex-col items-center gap-3 py-12 text-center">
              <AlertCircle className="text-primary h-8 w-8" aria-hidden="true" />
              <p className="font-semibold">Unable to Load Booking</p>
              <p className="text-muted-foreground text-xs">
                {detailQuery.error instanceof ApiClientError
                  ? detailQuery.error.message
                  : 'Booking does not exist or belongs to a different account.'}
              </p>
            </CardContent>
          </Card>
        ) : (
          <>
            {booking.requiresManualReview ? (
              <div
                role="alert"
                className="flex items-start gap-3 rounded-xl border border-amber-500/50 bg-amber-950/35 px-4 py-3 text-sm text-amber-100"
              >
                <ShieldAlert
                  className="mt-0.5 h-5 w-5 shrink-0 text-amber-400"
                  aria-hidden="true"
                />
                <div>
                  <p className="font-semibold">Manual Reconciliation / Refund Queued</p>
                  <p className="text-xs text-amber-200/85">{booking.reconciliationNote}</p>
                </div>
              </div>
            ) : null}

            <Card>
              <CardHeader>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="outline" className="font-mono text-xs font-bold">
                      {booking.bookingReference}
                    </Badge>
                    <BookingStatusBadge status={booking.status} />
                    <PaymentStatusBadge status={booking.paymentStatus} />
                  </div>
                  {booking.status === 'PENDING' ? (
                    <div className="flex flex-wrap gap-2">
                      <Button type="button" size="xs" asChild>
                        <Link href={`/checkout/${booking.id}`}>Resume Checkout</Link>
                      </Button>
                      <Button
                        type="button"
                        size="xs"
                        variant="outline"
                        disabled={cancelMutation.isPending}
                        onClick={() => cancelMutation.mutate()}
                      >
                        Cancel Unpaid Booking
                      </Button>
                    </div>
                  ) : null}
                </div>
                <CardTitle className="pt-2 text-xl">{booking.movieTitle}</CardTitle>
                <CardDescription className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="text-primary h-3.5 w-3.5" aria-hidden="true" />
                    {booking.branchName} · {booking.cinemaName} ({booking.screenName})
                  </span>
                  <span className="inline-flex items-center gap-1 font-mono">
                    <CalendarClock className="text-primary h-3.5 w-3.5" aria-hidden="true" />
                    {formatDateTime(booking.showtimeStart, booking.branchTimezone)} (
                    {booking.branchTimezone})
                  </span>
                </CardDescription>
              </CardHeader>

              <CardContent className="space-y-4">
                <div className="grid gap-2 sm:grid-cols-2">
                  {booking.seats.map((seat) => (
                    <div
                      key={seat.id}
                      className="border-border/80 bg-background/50 flex items-center justify-between rounded-lg border px-3 py-2 text-xs"
                    >
                      <div className="flex items-center gap-2">
                        <Ticket className="text-primary h-3.5 w-3.5" aria-hidden="true" />
                        <span className="font-mono font-bold">{seat.seatLabel}</span>
                        <span className="text-muted-foreground">{seat.categoryName}</span>
                      </div>
                      <span className="font-mono font-semibold">
                        {formatMoney(seat.ticketPrice, seat.currency)}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="border-border/80 bg-background/40 space-y-1.5 rounded-xl border p-4 text-xs">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Subtotal</span>
                    <span className="font-mono">
                      {formatMoney(booking.subtotal, booking.currency)}
                    </span>
                  </div>
                  {Number(booking.discountAmount) > 0 ? (
                    <div className="flex justify-between text-emerald-300">
                      <span>Discount</span>
                      <span className="font-mono">
                        -{formatMoney(booking.discountAmount, booking.currency)}
                      </span>
                    </div>
                  ) : null}
                  {Number(booking.serviceFeeAmount) > 0 ? (
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Service Fee</span>
                      <span className="font-mono">
                        {formatMoney(booking.serviceFeeAmount, booking.currency)}
                      </span>
                    </div>
                  ) : null}
                  {Number(booking.taxAmount) > 0 ? (
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Tax</span>
                      <span className="font-mono">
                        {formatMoney(booking.taxAmount, booking.currency)}
                      </span>
                    </div>
                  ) : null}
                  <div className="border-border/70 flex justify-between border-t pt-2 text-sm font-bold">
                    <span>Total Amount</span>
                    <span className="font-mono">
                      {formatMoney(booking.totalAmount, booking.currency)}
                    </span>
                  </div>
                </div>
              </CardContent>
            </Card>

            {bookingTicketsQuery.data && bookingTicketsQuery.data.tickets.length > 0 ? (
              <section id="digital-tickets" className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-lg font-bold text-white">Digital QR Entry Tickets</h2>
                    <p className="text-xs text-zinc-400">
                      Each seat receives a unique single-use QR pass. Present at cinema entry.
                    </p>
                  </div>
                </div>
                <div className="space-y-4">
                  {bookingTicketsQuery.data.tickets.map((ticket) => (
                    <DigitalTicketCard key={ticket.id} ticket={ticket} />
                  ))}
                </div>
              </section>
            ) : null}

            {/* Policy & Eligible Cancellation / Refund Section */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-sm">
                  <RotateCcw className="text-primary h-4 w-4" aria-hidden="true" />
                  Cancellation &amp; Refund Policy
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 text-xs">
                <p className="text-muted-foreground leading-relaxed">
                  {booking.cancellationPolicy.policySummary}
                </p>

                {booking.status === 'CONFIRMED' &&
                booking.cancellationPolicy.allowCustomerCancellation ? (
                  confirmRefundOpen ? (
                    <div className="border-border/80 bg-background/50 space-y-2 rounded-lg border p-3">
                      <label htmlFor="refund-reason" className="block font-medium">
                        Reason for cancellation &amp; refund request
                      </label>
                      <Input
                        id="refund-reason"
                        value={refundReason}
                        onChange={(e) => setRefundReason(e.target.value)}
                        placeholder="Schedule conflict or change of plans"
                        className="h-8 text-xs"
                      />
                      <div className="flex gap-2">
                        <Button
                          type="button"
                          size="xs"
                          variant="destructive"
                          disabled={refundMutation.isPending}
                          onClick={() => refundMutation.mutate()}
                        >
                          {refundMutation.isPending ? 'Submitting...' : 'Submit Refund Request'}
                        </Button>
                        <Button
                          type="button"
                          size="xs"
                          variant="outline"
                          onClick={() => setConfirmRefundOpen(false)}
                        >
                          Cancel
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <Button
                      type="button"
                      size="xs"
                      variant="outline"
                      onClick={() => setConfirmRefundOpen(true)}
                    >
                      Request Eligible Refund
                    </Button>
                  )
                ) : null}

                {booking.refunds.length > 0 ? (
                  <div className="space-y-2 pt-2">
                    <p className="font-semibold">Refund Records</p>
                    {booking.refunds.map((rf) => (
                      <div
                        key={rf.id}
                        className="border-border/80 bg-background/50 flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2"
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <RefundStatusBadge status={rf.status} />
                            <span className="font-mono font-bold tabular-nums">
                              {formatMoney(rf.amount, rf.currency)}
                            </span>
                          </div>
                          <p className="text-muted-foreground mt-0.5">{rf.reason}</p>
                        </div>
                        {rf.providerReference ? (
                          <span className="text-muted-foreground font-mono">
                            Ref: {rf.providerReference}
                          </span>
                        ) : null}
                      </div>
                    ))}
                  </div>
                ) : null}
              </CardContent>
            </Card>

            {/* Payments & Status History */}
            <div className="grid gap-6 md:grid-cols-2">
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-sm">
                    <CreditCard className="text-primary h-4 w-4" aria-hidden="true" />
                    Payment Attempts
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-2 text-xs">
                  {booking.payments.length === 0 ? (
                    <p className="text-muted-foreground">No payment attempts initiated yet.</p>
                  ) : (
                    booking.payments.map((p) => (
                      <div
                        key={p.id}
                        className="border-border/80 bg-background/50 space-y-1 rounded-lg border p-3"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-mono font-semibold">
                            {p.provider.toUpperCase()} · {p.paymentMethod}
                          </span>
                          <PaymentStatusBadge status={p.status} />
                        </div>
                        <div className="flex justify-between font-mono tabular-nums">
                          <span>{formatMoney(p.amount, p.currency)}</span>
                          <span className="text-muted-foreground">
                            {p.providerReference ?? p.id.slice(0, 8)}
                          </span>
                        </div>
                        {p.failureReason ? (
                          <p className="text-destructive text-[11px]">{p.failureReason}</p>
                        ) : null}
                      </div>
                    ))
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-sm">
                    <History className="text-primary h-4 w-4" aria-hidden="true" />
                    Booking Status Timeline
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-2 text-xs">
                  {booking.statusHistory.map((h) => (
                    <div
                      key={h.id}
                      className="border-border/80 bg-background/50 space-y-0.5 rounded-lg border p-3"
                    >
                      <div className="flex items-center justify-between font-semibold">
                        <span>
                          {h.fromStatus ? `${h.fromStatus} → ` : ''}
                          {h.toStatus}
                        </span>
                        <span className="text-muted-foreground font-mono text-[10px]">
                          {h.actorType}
                        </span>
                      </div>
                      {h.reason ? <p className="text-muted-foreground">{h.reason}</p> : null}
                    </div>
                  ))}
                </CardContent>
              </Card>
            </div>
          </>
        )}
      </div>
    </CustomerAccountShell>
  );
}
