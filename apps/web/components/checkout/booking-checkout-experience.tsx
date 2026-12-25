'use client';

import { formatMoney, type PaymentMethodValue } from '@scenovix/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  CreditCard,
  Info,
  Loader2,
  MapPin,
  ShieldCheck,
  Ticket,
  Trash2,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMemo, useRef, useState } from 'react';

import { CustomerShell } from '@/components/customer/customer-shell';
import { SeatHoldCountdown } from '@/components/seat-map/seat-hold-countdown';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useToast } from '@/components/ui/toast';
import { useCustomerBookingDetail } from '@/hooks/use-customer-bookings';
import { cancelUnpaidBooking, initiateBookingPayment } from '@/lib/api/customer-bookings.api';
import { ApiClientError } from '@/lib/api-client';
import { useAuth } from '@/providers/auth-provider';

import { BookingStatusBadge, PaymentStatusBadge } from './booking-status-badge';

function generateIdemKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `pay-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function formatBookingDateTime(iso: string, timeZone: string): string {
  try {
    return new Intl.DateTimeFormat('en-US', {
      timeZone: timeZone || 'UTC',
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

export function BookingCheckoutExperience({ bookingId }: { bookingId: string }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { accessToken } = useAuth();
  const { toast } = useToast();

  const [serverTimeOffsetMs, setServerTimeOffsetMs] = useState(0);

  const detailQuery = useCustomerBookingDetail(bookingId, (serverNowIso) => {
    const ms = new Date(serverNowIso).getTime();
    if (Number.isFinite(ms)) {
      setServerTimeOffsetMs(ms - Date.now());
    }
  });
  const booking = detailQuery.data;

  const [chosenMethod, setChosenMethod] = useState<PaymentMethodValue | null>(null);
  const [policyConfirmed, setPolicyConfirmed] = useState(false);
  const [confirmCancelOpen, setConfirmCancelOpen] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);

  const paymentIdemKeyRef = useRef<string>(generateIdemKey());

  const activeMethod = useMemo(() => {
    const methods = booking?.checkoutOptions.supportedMethods ?? [];
    if (chosenMethod && methods.some((m) => m.method === chosenMethod)) {
      return chosenMethod;
    }
    return methods[0]?.method ?? null;
  }, [booking?.checkoutOptions.supportedMethods, chosenMethod]);

  const initiateMutation = useMutation({
    mutationFn: (method: PaymentMethodValue) =>
      initiateBookingPayment({
        bookingId,
        paymentMethod: method,
        accessToken,
        idempotencyKey: paymentIdemKeyRef.current,
      }),
    onSuccess: (res) => {
      paymentIdemKeyRef.current = generateIdemKey();
      setCheckoutError(null);
      if (res.redirectUrl.startsWith('/')) {
        router.push(res.redirectUrl);
        return;
      }
      if (typeof window !== 'undefined') {
        const currentOrigin = window.location.origin;
        if (res.redirectUrl.startsWith(currentOrigin)) {
          router.push(res.redirectUrl.slice(currentOrigin.length));
          return;
        }
        window.location.assign(res.redirectUrl);
      }
    },
    onError: (err) => {
      paymentIdemKeyRef.current = generateIdemKey();
      const message =
        err instanceof ApiClientError
          ? err.message
          : 'Unable to initiate payment session right now.';
      setCheckoutError(message);
      void detailQuery.refetch();
      toast({
        variant: 'error',
        title: 'Payment initiation failed',
        description: message,
      });
    },
  });

  const cancelMutation = useMutation({
    mutationFn: () =>
      cancelUnpaidBooking({
        bookingId,
        reason: 'Customer cancelled booking during checkout review.',
        accessToken,
      }),
    onSuccess: (updated) => {
      queryClient.setQueryData(['customer', 'booking-detail', bookingId], updated);
      void queryClient.invalidateQueries({ queryKey: ['customer', 'bookings'] });
      toast({
        variant: 'success',
        title: 'Booking cancelled',
        description: 'Your held seats have been released back to the seat map.',
      });
      router.push(`/showtimes/${updated.showtimeId}/seats`);
    },
    onError: (err) => {
      toast({
        variant: 'error',
        title: 'Cancellation failed',
        description: err instanceof ApiClientError ? err.message : 'Unable to cancel booking.',
      });
    },
  });

  if (detailQuery.isLoading) {
    return (
      <CustomerShell>
        <main className="mx-auto w-full max-w-5xl space-y-6 px-4 py-10 sm:px-6">
          <div className="bg-muted/60 h-28 animate-pulse rounded-xl" />
          <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
            <div className="bg-muted/60 h-80 animate-pulse rounded-xl" />
            <div className="bg-muted/60 h-80 animate-pulse rounded-xl" />
          </div>
        </main>
      </CustomerShell>
    );
  }

  if (detailQuery.isError || !booking) {
    return (
      <CustomerShell>
        <main className="mx-auto w-full max-w-3xl px-4 py-12 sm:px-6">
          <Card>
            <CardContent className="flex flex-col items-center gap-4 py-14 text-center">
              <AlertCircle className="text-primary h-9 w-9" aria-hidden="true" />
              <div className="space-y-1">
                <h1 className="text-xl font-bold">Booking Checkout Unavailable</h1>
                <p className="text-muted-foreground text-sm">
                  {detailQuery.error instanceof ApiClientError
                    ? detailQuery.error.message
                    : 'We could not load this booking for checkout.'}
                </p>
              </div>
              <div className="flex flex-wrap gap-3">
                <Button type="button" variant="outline" asChild>
                  <Link href="/account/bookings">View My Bookings</Link>
                </Button>
                <Button type="button" asChild>
                  <Link href="/movies">Browse Movies</Link>
                </Button>
              </div>
            </CardContent>
          </Card>
        </main>
      </CustomerShell>
    );
  }

  const isPending = booking.status === 'PENDING';
  const isConfirmed = booking.status === 'CONFIRMED';

  return (
    <CustomerShell>
      <main className="mx-auto w-full max-w-6xl space-y-6 px-4 py-8 sm:px-6">
        <div className="border-border/80 flex flex-col gap-4 border-b pb-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="outline" className="font-mono text-xs">
                Ref: {booking.bookingReference}
              </Badge>
              <BookingStatusBadge status={booking.status} />
              <PaymentStatusBadge status={booking.paymentStatus} />
            </div>
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
              Review Booking &amp; Checkout
            </h1>
            <p className="text-muted-foreground flex flex-wrap items-center gap-x-4 gap-y-1 text-xs sm:text-sm">
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="text-primary h-3.5 w-3.5" aria-hidden="true" />
                {booking.branchName} · {booking.cinemaName} ({booking.screenName})
              </span>
              <span className="inline-flex items-center gap-1.5 font-mono">
                <CalendarClock className="text-primary h-3.5 w-3.5" aria-hidden="true" />
                {formatBookingDateTime(booking.showtimeStart, booking.branchTimezone)} (
                {booking.branchTimezone})
              </span>
            </p>
          </div>

          <Button type="button" variant="outline" size="sm" asChild>
            <Link href={`/account/bookings/${booking.id}`}>
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Booking Details
            </Link>
          </Button>
        </div>

        {isConfirmed ? (
          <Card className="border-emerald-500/40 bg-emerald-950/20">
            <CardContent className="flex flex-col gap-4 py-6 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-3">
                <CheckCircle2 className="mt-0.5 h-5 w-5 text-emerald-400" aria-hidden="true" />
                <div>
                  <p className="font-semibold text-emerald-100">
                    Booking {booking.bookingReference} is already confirmed!
                  </p>
                  <p className="text-xs text-emerald-200/80">
                    Your payment has been verified and seats are reserved for your screening.
                  </p>
                </div>
              </div>
              <Button type="button" asChild>
                <Link href={`/payment/success?bookingId=${booking.id}`}>
                  View Confirmation Summary
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </Button>
            </CardContent>
          </Card>
        ) : null}

        {!isPending && !isConfirmed ? (
          <Card className="border-amber-500/40 bg-amber-950/20">
            <CardContent className="flex flex-col gap-4 py-6 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-3">
                <AlertCircle className="mt-0.5 h-5 w-5 text-amber-400" aria-hidden="true" />
                <div>
                  <p className="font-semibold text-amber-100">
                    This booking is {booking.status.replace(/_/g, ' ').toLowerCase()}
                  </p>
                  <p className="text-xs text-amber-200/80">
                    {booking.reconciliationNote ??
                      'Online payment cannot be initiated on a closed booking. You may select seats again for this showtime.'}
                  </p>
                </div>
              </div>
              <Button type="button" variant="outline" asChild>
                <Link href={`/showtimes/${booking.showtimeId}/seats`}>Select Seats Again</Link>
              </Button>
            </CardContent>
          </Card>
        ) : null}

        {checkoutError ? (
          <div
            role="alert"
            className="border-destructive/50 bg-destructive/15 text-destructive-foreground flex items-start gap-2.5 rounded-xl border px-4 py-3 text-sm"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{checkoutError}</span>
          </div>
        ) : null}

        <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
          <div className="space-y-6">
            {/* Immutable Booking Context & Seats */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Ticket className="text-primary h-4 w-4" aria-hidden="true" />
                  {booking.movieTitle}
                </CardTitle>
                <CardDescription>
                  Locked seat allocation snapshot — {booking.seats.length}{' '}
                  {booking.seats.length === 1 ? 'seat' : 'seats'} reserved during checkout.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="grid gap-2 sm:grid-cols-2">
                  {booking.seats.map((seat) => (
                    <div
                      key={seat.id}
                      className="border-border/80 bg-background/50 flex items-center justify-between rounded-lg border px-3 py-2.5 text-xs"
                    >
                      <div>
                        <p className="font-mono font-bold">{seat.seatLabel}</p>
                        <p className="text-muted-foreground">
                          {seat.categoryName}
                          {seat.sectionName ? ` · ${seat.sectionName}` : ''}
                        </p>
                      </div>
                      <span className="font-mono font-semibold">
                        {formatMoney(seat.ticketPrice, seat.currency)}
                      </span>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>

            {/* Payment Method Selection */}
            {isPending ? (
              <Card>
                <CardHeader>
                  <div className="flex items-center justify-between gap-2">
                    <CardTitle className="flex items-center gap-2 text-base">
                      <CreditCard className="text-primary h-4 w-4" aria-hidden="true" />
                      Payment Method
                    </CardTitle>
                    {booking.checkoutOptions.isSandboxMode ? (
                      <Badge variant="secondary" className="text-[11px]">
                        Sandbox Test Mode
                      </Badge>
                    ) : null}
                  </div>
                  <CardDescription>{booking.checkoutOptions.providerLabel}</CardDescription>
                </CardHeader>

                <CardContent className="space-y-4">
                  {booking.checkoutOptions.notice ? (
                    <div className="border-border/80 bg-background/50 text-muted-foreground flex items-start gap-2 rounded-lg border p-3 text-xs">
                      <Info className="mt-0.5 h-4 w-4 shrink-0 text-sky-400" aria-hidden="true" />
                      <span>{booking.checkoutOptions.notice}</span>
                    </div>
                  ) : null}

                  {booking.checkoutOptions.configured ? (
                    <div
                      className="space-y-2.5"
                      role="radiogroup"
                      aria-label="Choose payment method"
                    >
                      {booking.checkoutOptions.supportedMethods.map((option) => {
                        const selected = activeMethod === option.method;
                        return (
                          <button
                            key={option.method}
                            type="button"
                            role="radio"
                            aria-checked={selected}
                            onClick={() => {
                              paymentIdemKeyRef.current = generateIdemKey();
                              setChosenMethod(option.method);
                            }}
                            className={`flex w-full items-start justify-between gap-3 rounded-xl border p-3.5 text-left transition-colors ${
                              selected
                                ? 'border-primary bg-primary/10'
                                : 'border-border/80 bg-background/40 hover:bg-accent/50'
                            }`}
                          >
                            <div className="space-y-0.5">
                              <p className="text-sm font-semibold">{option.label}</p>
                              <p className="text-muted-foreground text-xs">{option.description}</p>
                            </div>
                            <span
                              className={`mt-1 h-4 w-4 shrink-0 rounded-full border-2 ${
                                selected
                                  ? 'border-primary bg-primary'
                                  : 'border-muted-foreground/50'
                              }`}
                            />
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="border-destructive/40 bg-destructive/10 rounded-xl border p-4 text-xs">
                      Online payment providers are not currently configured on this environment.
                    </div>
                  )}

                  {/* Cancellation & Policy Disclosure */}
                  <div className="border-border/80 bg-background/40 space-y-2 rounded-xl border p-3.5 text-xs">
                    <p className="flex items-center gap-1.5 font-semibold">
                      <ShieldCheck className="text-primary h-4 w-4" aria-hidden="true" />
                      Booking &amp; Cancellation Policy
                    </p>
                    <p className="text-muted-foreground leading-relaxed">
                      {booking.cancellationPolicy.policySummary}
                    </p>

                    <label className="flex cursor-pointer items-start gap-2.5 pt-1">
                      <input
                        type="checkbox"
                        checked={policyConfirmed}
                        onChange={(e) => setPolicyConfirmed(e.target.checked)}
                        className="accent-primary mt-0.5 h-4 w-4 rounded"
                      />
                      <span className="font-medium">
                        I confirm the showtime ({booking.branchTimezone}), selected seats, and{' '}
                        {formatMoney(booking.totalAmount, booking.currency)} payable total.
                      </span>
                    </label>
                  </div>
                </CardContent>
              </Card>
            ) : null}
          </div>

          {/* Right Summary Sidebar */}
          <aside className="space-y-4">
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-sm">Authoritative Price Breakdown</CardTitle>
                <CardDescription className="text-xs">
                  Server-verified totals in BDT (৳)
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {isPending && booking.expiresAt ? (
                  <SeatHoldCountdown
                    expiresAt={booking.expiresAt}
                    serverTimeOffsetMs={serverTimeOffsetMs}
                    totalDurationSeconds={900}
                    onExpired={() => void detailQuery.refetch()}
                  />
                ) : null}

                <div className="space-y-2 text-xs">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">
                      Tickets ({booking.priceBreakdown.seatCount})
                    </span>
                    <span className="font-mono">
                      {formatMoney(booking.priceBreakdown.seatSubtotal, booking.currency)}
                    </span>
                  </div>

                  {Number(booking.priceBreakdown.discountAmount) > 0 ? (
                    <div className="flex justify-between text-emerald-300">
                      <span>
                        Promo Discount
                        {booking.priceBreakdown.appliedDiscount
                          ? ` (${booking.priceBreakdown.appliedDiscount.code})`
                          : ''}
                      </span>
                      <span className="font-mono">
                        -{formatMoney(booking.priceBreakdown.discountAmount, booking.currency)}
                      </span>
                    </div>
                  ) : null}

                  {Number(booking.priceBreakdown.serviceFeeAmount) > 0 ? (
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Service Fee</span>
                      <span className="font-mono">
                        {formatMoney(booking.priceBreakdown.serviceFeeAmount, booking.currency)}
                      </span>
                    </div>
                  ) : null}

                  {Number(booking.priceBreakdown.taxAmount) > 0 ? (
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">
                        Tax ({booking.priceBreakdown.taxRatePercent}%)
                      </span>
                      <span className="font-mono">
                        {formatMoney(booking.priceBreakdown.taxAmount, booking.currency)}
                      </span>
                    </div>
                  ) : null}

                  <div className="border-border/80 flex items-center justify-between border-t pt-3 text-sm font-bold">
                    <span>Total Payable</span>
                    <span className="font-mono text-base">
                      {formatMoney(booking.totalAmount, booking.currency)}
                    </span>
                  </div>
                </div>

                {isPending ? (
                  <div className="space-y-2.5 pt-1">
                    <Button
                      type="button"
                      className="w-full"
                      disabled={
                        !booking.checkoutOptions.configured ||
                        !activeMethod ||
                        !policyConfirmed ||
                        initiateMutation.isPending ||
                        cancelMutation.isPending
                      }
                      onClick={() => {
                        if (activeMethod) {
                          initiateMutation.mutate(activeMethod);
                        }
                      }}
                    >
                      {initiateMutation.isPending ? (
                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      ) : null}
                      <span>
                        {initiateMutation.isPending
                          ? 'Starting Payment Session...'
                          : `Pay ${formatMoney(booking.totalAmount, booking.currency)}`}
                      </span>
                      {!initiateMutation.isPending ? (
                        <ArrowRight className="h-4 w-4" aria-hidden="true" />
                      ) : null}
                    </Button>

                    {confirmCancelOpen ? (
                      <div className="border-destructive/40 bg-destructive/10 space-y-2 rounded-lg border p-3 text-xs">
                        <p className="font-medium">
                          Cancel this unpaid checkout and release seats immediately?
                        </p>
                        <div className="flex gap-2">
                          <Button
                            type="button"
                            size="xs"
                            variant="destructive"
                            className="flex-1"
                            disabled={cancelMutation.isPending}
                            onClick={() => cancelMutation.mutate()}
                          >
                            {cancelMutation.isPending ? 'Cancelling...' : 'Confirm Cancel'}
                          </Button>
                          <Button
                            type="button"
                            size="xs"
                            variant="outline"
                            className="flex-1"
                            onClick={() => setConfirmCancelOpen(false)}
                          >
                            Keep Checkout
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="text-muted-foreground hover:text-destructive w-full"
                        disabled={initiateMutation.isPending || cancelMutation.isPending}
                        onClick={() => setConfirmCancelOpen(true)}
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Cancel &amp; Release Seats</span>
                      </Button>
                    )}
                  </div>
                ) : null}
              </CardContent>
            </Card>
          </aside>
        </div>
      </main>
    </CustomerShell>
  );
}
