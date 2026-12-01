'use client';

import { AuthPortal, RoleCode } from '@scenovix/shared';
import { useQueryClient } from '@tanstack/react-query';
import { AlertCircle, Loader2, ShieldCheck } from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useRef, useState } from 'react';

import { AuthGuard } from '@/components/auth/auth-guard';
import { CustomerShell } from '@/components/customer/customer-shell';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { verifyBookingPayment } from '@/lib/api/customer-bookings.api';
import { ApiClientError } from '@/lib/api-client';
import { isValidUuid } from '@/lib/navigation-security';
import { useAuth } from '@/providers/auth-provider';

function PaymentReturnVerifier() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const { accessToken, isAuthenticated } = useAuth();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const triggeredRef = useRef(false);

  const bookingId = searchParams.get('bookingId') ?? '';
  const paymentId = searchParams.get('paymentId') ?? undefined;
  const provider = searchParams.get('provider') ?? undefined;
  const providerReference = searchParams.get('providerReference') ?? undefined;
  const valId = searchParams.get('valId') ?? undefined;

  useEffect(() => {
    if (!isAuthenticated || !accessToken || triggeredRef.current) {
      return;
    }

    if (!isValidUuid(bookingId)) {
      return;
    }

    triggeredRef.current = true;

    void verifyBookingPayment({
      bookingId,
      paymentId,
      provider,
      providerReference,
      valId,
      accessToken,
    })
      .then(async (res) => {
        await Promise.all([
          queryClient.invalidateQueries({
            queryKey: ['customer', 'booking-detail', bookingId],
          }),
          queryClient.invalidateQueries({ queryKey: ['customer', 'bookings'] }),
          queryClient.invalidateQueries({
            queryKey: ['customer', 'booking-payment-status', bookingId],
          }),
        ]);
        if (res.verified && res.bookingStatus === 'CONFIRMED') {
          router.replace(`/payment/success?bookingId=${encodeURIComponent(res.bookingId)}`);
          return;
        }
        if (res.paymentStatus === 'PENDING' || res.paymentStatus === 'PROCESSING') {
          router.replace(`/payment/pending?bookingId=${encodeURIComponent(res.bookingId)}`);
          return;
        }
        const reason = encodeURIComponent(res.message);
        router.replace(
          `/payment/failed?bookingId=${encodeURIComponent(res.bookingId)}&reason=${reason}`,
        );
      })
      .catch((err) => {
        setErrorMessage(
          err instanceof ApiClientError
            ? err.message
            : 'Unable to verify transaction status with the server.',
        );
      });
  }, [
    accessToken,
    bookingId,
    isAuthenticated,
    paymentId,
    provider,
    providerReference,
    queryClient,
    router,
    valId,
  ]);

  if (!isValidUuid(bookingId)) {
    return (
      <CustomerShell>
        <main className="mx-auto w-full max-w-xl px-4 py-12 sm:px-6">
          <Card>
            <CardContent className="flex flex-col items-center gap-4 py-12 text-center">
              <AlertCircle className="text-primary h-9 w-9" aria-hidden="true" />
              <div className="space-y-1">
                <h1 className="text-lg font-bold">Invalid Payment Return Reference</h1>
                <p className="text-muted-foreground text-sm">
                  The return link does not reference a valid booking identifier.
                </p>
              </div>
              <Button type="button" asChild>
                <Link href="/account/bookings">View My Bookings</Link>
              </Button>
            </CardContent>
          </Card>
        </main>
      </CustomerShell>
    );
  }

  return (
    <CustomerShell>
      <main className="mx-auto w-full max-w-xl px-4 py-14 sm:px-6">
        <Card>
          <CardContent className="flex flex-col items-center gap-4 py-12 text-center">
            {errorMessage ? (
              <>
                <AlertCircle className="text-primary h-9 w-9" aria-hidden="true" />
                <div className="space-y-1">
                  <h1 className="text-lg font-bold">Payment Verification Interrupted</h1>
                  <p className="text-muted-foreground text-sm">{errorMessage}</p>
                </div>
                <div className="flex flex-wrap gap-3">
                  <Button type="button" asChild>
                    <Link href={`/checkout/${bookingId}`}>Return to Checkout</Link>
                  </Button>
                  <Button type="button" variant="outline" asChild>
                    <Link href={`/account/bookings/${bookingId}`}>Inspect Booking</Link>
                  </Button>
                </div>
              </>
            ) : (
              <>
                <div className="bg-primary/15 text-primary rounded-full p-3">
                  <Loader2 className="h-7 w-7 animate-spin" aria-hidden="true" />
                </div>
                <div className="space-y-1.5">
                  <h1 className="flex items-center justify-center gap-1.5 text-lg font-bold">
                    <ShieldCheck className="text-primary h-4 w-4" aria-hidden="true" />
                    Verifying Payment Independently
                  </h1>
                  <p className="text-muted-foreground text-sm">
                    Please wait while Scenovix confirms your transaction and finalizes seat
                    allocation directly with the gateway.
                  </p>
                </div>
              </>
            )}
          </CardContent>
        </Card>
      </main>
    </CustomerShell>
  );
}

export default function PaymentReturnPage() {
  return (
    <AuthGuard portal={AuthPortal.Customer} allowedRoles={[RoleCode.Customer]} preserveReturnUrl>
      <Suspense>
        <PaymentReturnVerifier />
      </Suspense>
    </AuthGuard>
  );
}
