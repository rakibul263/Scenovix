'use client';

import { AuthPortal, RoleCode } from '@scenovix/shared';
import { Clock, Loader2, RefreshCw } from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useState } from 'react';

import { AuthGuard } from '@/components/auth/auth-guard';
import { BookingStatusBadge, PaymentStatusBadge } from '@/components/checkout/booking-status-badge';
import { CustomerShell } from '@/components/customer/customer-shell';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useCustomerBookingPaymentStatus } from '@/hooks/use-customer-bookings';
import { verifyBookingPayment } from '@/lib/api/customer-bookings.api';
import { useAuth } from '@/providers/auth-provider';

function PaymentPendingContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const bookingId = searchParams.get('bookingId') ?? '';
  const { accessToken } = useAuth();
  const [checking, setChecking] = useState(false);

  const statusQuery = useCustomerBookingPaymentStatus(bookingId);
  const statusData = statusQuery.data;

  async function handleRecheck() {
    if (!bookingId) return;
    setChecking(true);
    try {
      const res = await verifyBookingPayment({
        bookingId,
        paymentId: statusData?.latestPayment?.id,
        provider: statusData?.latestPayment?.provider,
        providerReference: statusData?.latestPayment?.providerReference ?? undefined,
        accessToken,
      });
      if (res.verified && res.bookingStatus === 'CONFIRMED') {
        router.replace(`/payment/success?bookingId=${encodeURIComponent(bookingId)}`);
        return;
      }
      if (res.paymentStatus === 'FAILED' || res.paymentStatus === 'CANCELLED') {
        router.replace(
          `/payment/failed?bookingId=${encodeURIComponent(bookingId)}&reason=${encodeURIComponent(res.message)}`,
        );
        return;
      }
      await statusQuery.refetch();
    } finally {
      setChecking(false);
    }
  }

  return (
    <CustomerShell>
      <main className="mx-auto w-full max-w-xl px-4 py-12 sm:px-6">
        <Card className="border-amber-500/40">
          <CardHeader className="text-center">
            <div className="mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-full bg-amber-500/15 text-amber-300">
              <Clock className="h-7 w-7" aria-hidden="true" />
            </div>
            <CardTitle className="text-2xl font-bold">Payment Verification Pending</CardTitle>
            <CardDescription>
              The gateway has not finalized settlement yet. Your seats remain protected while
              awaiting confirmation within the checkout window.
            </CardDescription>
          </CardHeader>

          <CardContent className="space-y-5">
            {statusData ? (
              <div className="flex flex-wrap items-center justify-center gap-2">
                <span className="font-mono text-xs font-bold">{statusData.bookingReference}</span>
                <BookingStatusBadge
                  status={
                    statusData.bookingStatus as
                      'PENDING' | 'CONFIRMED' | 'FAILED' | 'EXPIRED' | 'CANCELLED'
                  }
                />
                <PaymentStatusBadge status={statusData.paymentStatus} />
              </div>
            ) : null}

            <div className="flex flex-wrap justify-center gap-3">
              <Button
                type="button"
                disabled={checking || !bookingId}
                onClick={() => void handleRecheck()}
              >
                {checking ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <RefreshCw className="h-4 w-4" aria-hidden="true" />
                )}
                <span>{checking ? 'Checking Gateway...' : 'Check Payment Status'}</span>
              </Button>

              {bookingId ? (
                <Button type="button" variant="outline" asChild>
                  <Link href={`/checkout/${bookingId}`}>Back to Checkout</Link>
                </Button>
              ) : null}
            </div>
          </CardContent>
        </Card>
      </main>
    </CustomerShell>
  );
}

export default function PaymentPendingPage() {
  return (
    <AuthGuard portal={AuthPortal.Customer} allowedRoles={[RoleCode.Customer]} preserveReturnUrl>
      <Suspense>
        <PaymentPendingContent />
      </Suspense>
    </AuthGuard>
  );
}
