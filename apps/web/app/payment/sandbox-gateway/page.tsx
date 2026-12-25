'use client';

import { formatMoney } from '@scenovix/shared';
import { AlertTriangle, CheckCircle2, Clock, Loader2, XCircle } from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useState } from 'react';

import { CustomerShell } from '@/components/customer/customer-shell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { completeSandboxGatewayOutcome } from '@/lib/api/customer-bookings.api';
import { ApiClientError } from '@/lib/api-client';

function SandboxGatewayInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [submitting, setSubmitting] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const bookingId = searchParams.get('bookingId') ?? '';
  const bookingReference = searchParams.get('bookingReference') ?? '';
  const paymentId = searchParams.get('paymentId') ?? '';
  const providerReference = searchParams.get('providerReference') ?? '';
  const amount = searchParams.get('amount') ?? '0';
  const currency = searchParams.get('currency') ?? 'BDT';
  const method = searchParams.get('method') ?? 'CARD';

  async function handleOutcome(outcome: 'SUCCESS' | 'FAILED' | 'CANCELLED' | 'PENDING') {
    setSubmitting(outcome);
    setErrorMsg(null);
    try {
      await completeSandboxGatewayOutcome({
        providerReference,
        outcome,
        bookingId,
        paymentId,
      });

      const query = new URLSearchParams({
        bookingId,
        paymentId,
        provider: 'sandbox_test',
        providerReference,
        valId: `sbx-val-${providerReference}`,
      });
      router.push(`/payment/return?${query.toString()}`);
    } catch (err) {
      setErrorMsg(
        err instanceof ApiClientError ? err.message : 'Unable to submit sandbox test outcome.',
      );
      setSubmitting(null);
    }
  }

  return (
    <CustomerShell>
      <main className="mx-auto w-full max-w-xl px-4 py-12 sm:px-6">
        <Card className="border-amber-500/40">
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <Badge variant="outline" className="border-amber-500/50 text-amber-300">
                Non-Production Sandbox Simulator
              </Badge>
              <span className="font-mono text-xs">{method}</span>
            </div>
            <CardTitle className="pt-2 text-xl">Scenovix Sandbox Test Gateway</CardTitle>
            <CardDescription>
              Simulated authorization screen for testing webhook verification and return handling.
              No real funds are processed.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="border-border/80 bg-background/50 space-y-2 rounded-xl border p-4 text-sm">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Booking Reference</span>
                <span className="font-mono font-bold">{bookingReference || bookingId}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Gateway Reference</span>
                <span className="font-mono text-xs">{providerReference}</span>
              </div>
              <div className="border-border/70 flex justify-between border-t pt-2 text-base font-bold">
                <span>Authorized Amount</span>
                <span className="font-mono">{formatMoney(amount, currency)}</span>
              </div>
            </div>

            {errorMsg ? (
              <div
                role="alert"
                className="border-destructive/50 bg-destructive/15 text-destructive-foreground flex items-start gap-2 rounded-lg border p-3 text-xs"
              >
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{errorMsg}</span>
              </div>
            ) : null}

            <div className="grid gap-2.5">
              <Button
                type="button"
                disabled={Boolean(submitting) || !providerReference}
                onClick={() => void handleOutcome('SUCCESS')}
              >
                {submitting === 'SUCCESS' ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                )}
                <span>Approve Sandbox Payment</span>
              </Button>

              <Button
                type="button"
                variant="destructive"
                disabled={Boolean(submitting) || !providerReference}
                onClick={() => void handleOutcome('FAILED')}
              >
                <XCircle className="h-4 w-4" aria-hidden="true" />
                <span>Simulate Payment Decline</span>
              </Button>

              <Button
                type="button"
                variant="outline"
                disabled={Boolean(submitting) || !providerReference}
                onClick={() => void handleOutcome('PENDING')}
              >
                <Clock className="h-4 w-4" aria-hidden="true" />
                <span>Simulate Pending Verification</span>
              </Button>

              <Button
                type="button"
                variant="ghost"
                disabled={Boolean(submitting) || !providerReference}
                onClick={() => void handleOutcome('CANCELLED')}
              >
                <span>Cancel &amp; Return to Scenovix</span>
              </Button>
            </div>
          </CardContent>
        </Card>
      </main>
    </CustomerShell>
  );
}

export default function SandboxGatewayPage() {
  return (
    <Suspense>
      <SandboxGatewayInner />
    </Suspense>
  );
}
