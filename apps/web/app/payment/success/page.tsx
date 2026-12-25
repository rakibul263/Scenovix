'use client';

import { AuthPortal, formatMoney, RoleCode } from '@scenovix/shared';
import {
  AlertCircle,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  MapPin,
  QrCode,
  Ticket,
} from 'lucide-react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense } from 'react';

import { AuthGuard } from '@/components/auth/auth-guard';
import { BookingStatusBadge, PaymentStatusBadge } from '@/components/checkout/booking-status-badge';
import { CustomerShell } from '@/components/customer/customer-shell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useCustomerBookingDetail } from '@/hooks/use-customer-bookings';

function formatLocalShowtime(iso: string, tz: string): string {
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

function PaymentSuccessContent() {
  const searchParams = useSearchParams();
  const bookingId = searchParams.get('bookingId') ?? '';
  const bookingQuery = useCustomerBookingDetail(bookingId);
  const booking = bookingQuery.data;

  if (bookingQuery.isLoading) {
    return (
      <CustomerShell>
        <main className="mx-auto w-full max-w-3xl px-4 py-12 sm:px-6">
          <div className="bg-muted/60 h-64 animate-pulse rounded-xl" />
        </main>
      </CustomerShell>
    );
  }

  if (!booking || booking.status !== 'CONFIRMED') {
    return (
      <CustomerShell>
        <main className="mx-auto w-full max-w-2xl px-4 py-12 sm:px-6">
          <Card>
            <CardContent className="flex flex-col items-center gap-4 py-12 text-center">
              <AlertCircle className="text-primary h-9 w-9" aria-hidden="true" />
              <div className="space-y-1">
                <h1 className="text-xl font-bold">Booking Not Confirmed Yet</h1>
                <p className="text-muted-foreground text-sm">
                  This page only displays bookings whose payment has been verified and confirmed by
                  the backend.
                </p>
              </div>
              <div className="flex flex-wrap gap-3">
                {bookingId ? (
                  <Button type="button" asChild>
                    <Link href={`/account/bookings/${bookingId}`}>View Booking Status</Link>
                  </Button>
                ) : null}
                <Button type="button" variant="outline" asChild>
                  <Link href="/account/bookings">My Bookings</Link>
                </Button>
              </div>
            </CardContent>
          </Card>
        </main>
      </CustomerShell>
    );
  }

  return (
    <CustomerShell>
      <main className="mx-auto w-full max-w-3xl space-y-6 px-4 py-10 sm:px-6">
        <Card className="border-emerald-500/40 bg-emerald-950/15">
          <CardHeader className="text-center">
            <div className="mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-400">
              <CheckCircle2 className="h-7 w-7" aria-hidden="true" />
            </div>
            <CardTitle className="text-2xl font-bold">
              <h1>Booking Confirmed</h1>
            </CardTitle>
            <CardDescription>
              Payment has been independently verified and your cinema seats are locked in.
            </CardDescription>
            <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
              <Badge variant="outline" className="font-mono text-sm font-bold">
                {booking.bookingReference}
              </Badge>
              <BookingStatusBadge status={booking.status} />
              <PaymentStatusBadge status={booking.paymentStatus} />
            </div>
          </CardHeader>

          <CardContent className="space-y-5">
            <div className="border-border/80 bg-background/60 space-y-3 rounded-xl border p-4 text-sm">
              <p className="text-lg font-bold">{booking.movieTitle}</p>
              <div className="text-muted-foreground space-y-1 text-xs sm:text-sm">
                <p className="flex items-center gap-2">
                  <MapPin className="text-primary h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>
                    {booking.branchName} · {booking.cinemaName} ({booking.screenName})
                  </span>
                </p>
                <p className="flex items-center gap-2 font-mono">
                  <CalendarClock className="text-primary h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>
                    {formatLocalShowtime(booking.showtimeStart, booking.branchTimezone)} (
                    {booking.branchTimezone})
                  </span>
                </p>
                <p className="flex items-center gap-2">
                  <Ticket className="text-primary h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="text-foreground font-mono font-semibold">
                    Seats: {booking.seatLabels.join(', ')}
                  </span>
                </p>
              </div>
            </div>

            <div className="border-border/80 bg-background/40 flex items-center justify-between rounded-xl border px-4 py-3 text-sm">
              <span className="text-muted-foreground">Verified Amount Paid</span>
              <span className="font-mono text-base font-bold">
                {formatMoney(booking.totalAmount, booking.currency)}
              </span>
            </div>

            <div className="flex flex-wrap justify-center gap-3 pt-2">
              <Button type="button" asChild>
                <Link href={`/account/bookings/${booking.id}#digital-tickets`}>
                  <QrCode className="h-4 w-4" aria-hidden="true" />
                  View Digital Tickets &amp; QR
                </Link>
              </Button>
              <Button type="button" variant="outline" asChild>
                <Link href={`/account/bookings/${booking.id}`}>
                  View Booking Receipt &amp; History
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </Button>
              <Button type="button" variant="ghost" asChild>
                <Link href="/movies">Browse More Movies</Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      </main>
    </CustomerShell>
  );
}

export default function PaymentSuccessPage() {
  return (
    <AuthGuard portal={AuthPortal.Customer} allowedRoles={[RoleCode.Customer]} preserveReturnUrl>
      <Suspense>
        <PaymentSuccessContent />
      </Suspense>
    </AuthGuard>
  );
}
