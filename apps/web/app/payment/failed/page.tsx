'use client';

import { AuthPortal, RoleCode } from '@scenovix/shared';
import { AlertCircle, ArrowLeft, RefreshCw, XCircle } from 'lucide-react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense } from 'react';

import { AuthGuard } from '@/components/auth/auth-guard';
import { BookingStatusBadge, PaymentStatusBadge } from '@/components/checkout/booking-status-badge';
import { CustomerShell } from '@/components/customer/customer-shell';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useCustomerBookingDetail } from '@/hooks/use-customer-bookings';

function PaymentFailedContent() {
  const searchParams = useSearchParams();
  const bookingId = searchParams.get('bookingId') ?? '';
  const reasonParam = searchParams.get('reason');
  const bookingQuery = useCustomerBookingDetail(bookingId);
  const booking = bookingQuery.data;

  const canRetryCheckout = booking?.status === 'PENDING';

  return (
    <CustomerShell>
      <main className="mx-auto w-full max-w-2xl px-4 py-12 sm:px-6">
        <Card className="border-destructive/40">
          <CardHeader className="text-center">
            <div className="bg-destructive/15 text-destructive mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-full">
              <XCircle className="h-7 w-7" aria-hidden="true" />
            </div>
            <CardTitle className="text-2xl font-bold">
              <h1>Payment Not Completed</h1>
            </CardTitle>
            <CardDescription>
              {booking?.requiresManualReview
                ? 'Late payment conflict detected; see resolution details below.'
                : 'Your transaction was declined, cancelled, or failed verification.'}
            </CardDescription>
          </CardHeader>

          <CardContent className="space-y-5">
            {booking ? (
              <div className="flex flex-wrap items-center justify-center gap-2">
                <span className="font-mono text-xs font-bold">{booking.bookingReference}</span>
                <BookingStatusBadge status={booking.status} />
                <PaymentStatusBadge status={booking.paymentStatus} />
              </div>
            ) : null}

            <div className="border-border/80 bg-background/50 flex items-start gap-2.5 rounded-xl border p-4 text-sm">
              <AlertCircle className="text-primary mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <p className="text-muted-foreground">
                {booking?.reconciliationNote ||
                  reasonParam ||
                  'No confirmed charge completed this reservation.'}
              </p>
            </div>

            <div className="flex flex-wrap justify-center gap-3">
              {canRetryCheckout && booking ? (
                <Button type="button" asChild>
                  <Link href={`/checkout/${booking.id}`}>
                    <RefreshCw className="h-4 w-4" aria-hidden="true" />
                    Retry Payment on Checkout
                  </Link>
                </Button>
              ) : booking ? (
                <Button type="button" asChild>
                  <Link href={`/showtimes/${booking.showtimeId}/seats`}>Choose Seats Again</Link>
                </Button>
              ) : null}

              <Button type="button" variant="outline" asChild>
                <Link href={booking ? `/account/bookings/${booking.id}` : '/account/bookings'}>
                  <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                  View My Bookings
                </Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      </main>
    </CustomerShell>
  );
}

export default function PaymentFailedPage() {
  return (
    <AuthGuard portal={AuthPortal.Customer} allowedRoles={[RoleCode.Customer]} preserveReturnUrl>
      <Suspense>
        <PaymentFailedContent />
      </Suspense>
    </AuthGuard>
  );
}
