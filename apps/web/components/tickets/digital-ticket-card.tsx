'use client';

import type { CustomerTicketDetailDto } from '@scenovix/shared';
import { CalendarClock, Download, MapPin, Printer, ShieldAlert, Ticket } from 'lucide-react';
import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { downloadCustomerTicketPdf } from '@/lib/api/tickets.api';
import { useAuth } from '@/providers/auth-provider';

import { QrCodeMatrix } from './qr-code-matrix';
import { TicketStatusBadge } from './ticket-status-badge';

function formatInTimezone(iso: string, tz: string): string {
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

export function DigitalTicketCard({
  ticket,
  showActions = true,
}: {
  ticket: CustomerTicketDetailDto;
  showActions?: boolean;
}) {
  const { accessToken } = useAuth();
  const [downloading, setDownloading] = useState(false);

  const handleDownloadPdf = async () => {
    setDownloading(true);
    try {
      await downloadCustomerTicketPdf(accessToken, ticket.id, ticket.ticketNumber);
    } finally {
      setDownloading(false);
    }
  };

  return (
    <Card className="ticket-printable overflow-hidden border-zinc-800 bg-zinc-900/75">
      <CardHeader className="border-b border-zinc-800/80 pb-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="space-y-0.5">
            <p className="font-mono text-xs text-amber-400">
              {ticket.ticketNumber} · Booking {ticket.bookingReference}
            </p>
            <CardTitle className="text-lg text-white">{ticket.movieTitle}</CardTitle>
          </div>
          <TicketStatusBadge status={ticket.status} />
        </div>
        <CardDescription className="flex flex-wrap gap-x-4 gap-y-1 pt-1 text-xs text-zinc-400">
          <span className="inline-flex items-center gap-1.5">
            <MapPin className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
            {ticket.branchName} · {ticket.cinemaName} ({ticket.screenName})
          </span>
          <span className="inline-flex items-center gap-1.5 font-mono">
            <CalendarClock className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
            {formatInTimezone(ticket.showtimeStart, ticket.branchTimezone)} ({ticket.branchTimezone}
            )
          </span>
        </CardDescription>
      </CardHeader>

      <CardContent className="grid gap-6 p-5 sm:grid-cols-[1fr_auto] sm:items-center">
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 rounded-xl border border-zinc-800 bg-zinc-950/60 p-3.5 text-xs">
            <div>
              <p className="text-zinc-500 uppercase">Seat Assignment</p>
              <p className="mt-1 flex items-center gap-1.5 font-mono text-base font-bold text-white">
                <Ticket className="h-4 w-4 text-amber-400" aria-hidden="true" />
                {ticket.seatLabel}
              </p>
            </div>
            <div>
              <p className="text-zinc-500 uppercase">Category</p>
              <p className="mt-1 text-sm font-semibold text-zinc-200">{ticket.seatCategory}</p>
            </div>
            <div>
              <p className="text-zinc-500 uppercase">Doors Open</p>
              <p className="mt-1 font-mono text-zinc-300">
                {formatInTimezone(ticket.entryWindowOpenAt, ticket.branchTimezone)}
              </p>
            </div>
            <div>
              <p className="text-zinc-500 uppercase">Channel</p>
              <p className="mt-1 font-mono text-zinc-300">{ticket.channel}</p>
            </div>
          </div>

          {ticket.entryInstructions ? (
            <p className="rounded-lg border border-zinc-800 bg-zinc-950/40 px-3 py-2 text-xs text-zinc-300">
              {ticket.entryInstructions}
            </p>
          ) : null}

          {ticket.checkedInAt ? (
            <p className="text-xs text-sky-300">
              Checked in on {formatInTimezone(ticket.checkedInAt, ticket.branchTimezone)}.
            </p>
          ) : null}

          {ticket.revocationReason ? (
            <div className="flex items-start gap-2 rounded-lg border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" aria-hidden="true" />
              <span>{ticket.revocationReason}</span>
            </div>
          ) : null}

          {showActions ? (
            <div className="no-print flex flex-wrap gap-2 pt-1">
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={downloading}
                onClick={handleDownloadPdf}
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                {downloading ? 'Preparing PDF...' : 'Download PDF'}
              </Button>
              <Button type="button" size="sm" variant="ghost" onClick={() => window.print()}>
                <Printer className="h-4 w-4" aria-hidden="true" />
                Print Ticket
              </Button>
            </div>
          ) : null}
        </div>

        <div className="flex flex-col items-center justify-center gap-2">
          {ticket.status === 'ISSUED' && ticket.qrPayload ? (
            <>
              <QrCodeMatrix
                value={ticket.qrPayload}
                size={188}
                label={`QR Code for ticket ${ticket.ticketNumber}, seat ${ticket.seatLabel}`}
              />
              <p className="text-center font-mono text-[11px] text-zinc-400">
                Single-use QR · {ticket.seatLabel}
              </p>
            </>
          ) : (
            <div className="flex h-[196px] w-[196px] flex-col items-center justify-center rounded-xl border border-dashed border-zinc-700 bg-zinc-950/60 p-4 text-center">
              <p className="font-mono text-xs font-semibold text-zinc-300">QR Inactive</p>
              <p className="mt-1 text-[11px] text-zinc-500">
                {ticket.status === 'CHECKED_IN'
                  ? 'Already redeemed at cinema entry.'
                  : `Credential revoked (${ticket.status}).`}
              </p>
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
