'use client';

import {
  AlertCircle,
  CalendarClock,
  CheckCircle2,
  MapPin,
  ScanLine,
  ShieldCheck,
  Ticket,
} from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';

import { CustomerShell } from '@/components/customer/customer-shell';
import { ScanResultBadge, TicketStatusBadge } from '@/components/tickets/ticket-status-badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { usePublicTicketVerify } from '@/hooks/use-tickets';

function formatInTz(iso: string | null, tz: string | null): string {
  if (!iso) return 'N/A';
  try {
    return new Intl.DateTimeFormat('en-US', {
      timeZone: tz || 'UTC',
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export default function PublicTicketVerifyPage() {
  const params = useParams<{ token: string }>();
  const token = typeof params?.token === 'string' ? params.token : '';
  const query = usePublicTicketVerify(token);
  const data = query.data;

  return (
    <CustomerShell>
      <main className="mx-auto w-full max-w-xl px-4 py-12 sm:px-6">
        <Card className="border-zinc-800 bg-zinc-900/80">
          <CardHeader className="text-center">
            <div className="mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-full border border-amber-500/30 bg-amber-500/10">
              {data?.valid ? (
                <CheckCircle2 className="h-6 w-6 text-emerald-400" aria-hidden="true" />
              ) : (
                <AlertCircle className="h-6 w-6 text-amber-400" aria-hidden="true" />
              )}
            </div>
            <CardTitle className="text-xl text-white">Scenovix Ticket Verification</CardTitle>
            <CardDescription className="text-xs text-zinc-400">
              Public credential check. Official cinema entry check-in requires an authenticated
              branch scanner terminal.
            </CardDescription>
          </CardHeader>

          <CardContent className="space-y-4">
            {query.isLoading ? (
              <div className="bg-muted/50 h-40 animate-pulse rounded-xl" />
            ) : !data ? (
              <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-center text-sm text-rose-200">
                Unable to verify ticket token at this time.
              </div>
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <ScanResultBadge code={data.resultCode} />
                  {data.ticketStatus ? <TicketStatusBadge status={data.ticketStatus} /> : null}
                </div>

                <p className="rounded-lg border border-zinc-800 bg-zinc-950/60 p-3 text-center text-sm text-zinc-200">
                  {data.message}
                </p>

                {data.ticketNumber ? (
                  <div className="space-y-2 rounded-xl border border-zinc-800 bg-zinc-950/60 p-4 text-xs">
                    <div className="flex items-center justify-between font-mono text-zinc-300">
                      <span>Ticket Number</span>
                      <span className="font-bold text-amber-400">{data.ticketNumber}</span>
                    </div>
                    <div className="flex items-center justify-between font-mono text-zinc-300">
                      <span>Booking Ref</span>
                      <span>{data.bookingReference}</span>
                    </div>
                    <div className="border-t border-zinc-800 pt-2">
                      <p className="text-sm font-bold text-white">{data.movieTitle}</p>
                      <p className="mt-1 flex items-center gap-1.5 text-zinc-400">
                        <MapPin className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
                        {data.branchName} · {data.cinemaName} ({data.screenName})
                      </p>
                      <p className="mt-1 flex items-center gap-1.5 font-mono text-zinc-400">
                        <CalendarClock className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
                        {formatInTz(data.showtimeStart, data.branchTimezone)} ({data.branchTimezone}
                        )
                      </p>
                      <p className="mt-1 flex items-center gap-1.5 font-mono text-zinc-200">
                        <Ticket className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
                        Seat {data.seatLabel} · {data.seatCategory}
                      </p>
                    </div>
                  </div>
                ) : null}

                <div className="flex flex-wrap justify-center gap-2 pt-2">
                  <Button type="button" size="sm" asChild>
                    <Link href="/pos/scanner">
                      <ScanLine className="h-4 w-4" aria-hidden="true" />
                      Cinema Staff Scanner
                    </Link>
                  </Button>
                  <Button type="button" variant="outline" size="sm" asChild>
                    <Link href="/account/tickets">
                      <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                      My Customer Tickets
                    </Link>
                  </Button>
                </div>
              </>
            )}
          </CardContent>
        </Card>
      </main>
    </CustomerShell>
  );
}
