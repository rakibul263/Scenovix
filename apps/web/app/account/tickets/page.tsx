'use client';

import { AuthPortal, RoleCode, type TicketStatusValue } from '@scenovix/shared';
import { CalendarClock, MapPin, QrCode, Ticket } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';

import { AuthGuard } from '@/components/auth/auth-guard';
import { CustomerAccountShell } from '@/components/customer/customer-account-shell';
import { TicketStatusBadge } from '@/components/tickets/ticket-status-badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { useCustomerTickets } from '@/hooks/use-tickets';

const FILTER_OPTIONS: Array<{ label: string; value: TicketStatusValue | 'ALL' }> = [
  { label: 'All Tickets', value: 'ALL' },
  { label: 'Valid (Issued)', value: 'ISSUED' },
  { label: 'Checked In', value: 'CHECKED_IN' },
  { label: 'Refunded / Cancelled', value: 'REFUNDED' },
];

function formatInTz(iso: string, tz: string): string {
  try {
    return new Intl.DateTimeFormat('en-US', {
      timeZone: tz || 'UTC',
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

function CustomerTicketsContent() {
  const [statusFilter, setStatusFilter] = useState<TicketStatusValue | 'ALL'>('ALL');
  const ticketsQuery = useCustomerTickets(
    statusFilter === 'ALL' ? undefined : { status: statusFilter },
  );

  const items = ticketsQuery.data ?? [];

  return (
    <CustomerAccountShell
      title="My Digital Tickets"
      description="Present your unique single-use QR ticket at cinema entry or download a printable pass."
    >
      <div className="space-y-5">
        <div className="flex flex-wrap gap-2">
          {FILTER_OPTIONS.map((opt) => (
            <Button
              key={opt.value}
              type="button"
              size="xs"
              variant={statusFilter === opt.value ? 'default' : 'outline'}
              onClick={() => setStatusFilter(opt.value)}
            >
              {opt.label}
            </Button>
          ))}
        </div>

        {ticketsQuery.isLoading ? (
          <div className="space-y-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="bg-muted/50 h-28 animate-pulse rounded-xl" />
            ))}
          </div>
        ) : items.length === 0 ? (
          <Card>
            <CardContent className="flex flex-col items-center gap-3 py-12 text-center">
              <QrCode className="text-primary h-8 w-8" aria-hidden="true" />
              <p className="font-semibold">No Digital Tickets Found</p>
              <p className="text-muted-foreground max-w-md text-xs">
                Digital QR passes appear automatically as soon as your booking payment is confirmed.
              </p>
              <Button type="button" size="sm" asChild>
                <Link href="/account/bookings">View My Bookings</Link>
              </Button>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-3">
            {items.map((ticket) => (
              <Card key={ticket.id} className="border-zinc-800 bg-zinc-900/70">
                <CardContent className="flex flex-wrap items-center justify-between gap-4 p-4">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-amber-400">
                        {ticket.ticketNumber}
                      </span>
                      <TicketStatusBadge status={ticket.status} />
                      <span className="font-mono text-[11px] text-zinc-500">
                        Seat {ticket.seatLabel} · {ticket.seatCategory}
                      </span>
                    </div>
                    <p className="text-base font-bold text-white">{ticket.movieTitle}</p>
                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-zinc-400">
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
                        {ticket.branchName} · {ticket.screenName}
                      </span>
                      <span className="inline-flex items-center gap-1 font-mono">
                        <CalendarClock className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
                        {formatInTz(ticket.showtimeStart, ticket.branchTimezone)} (
                        {ticket.branchTimezone})
                      </span>
                      <span className="inline-flex items-center gap-1 font-mono">
                        <Ticket className="h-3.5 w-3.5 text-zinc-400" aria-hidden="true" />
                        {ticket.bookingReference}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <Button type="button" size="sm" asChild>
                      <Link href={`/account/tickets/${ticket.id}`}>
                        <QrCode className="h-4 w-4" aria-hidden="true" />
                        Open QR Ticket
                      </Link>
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>
    </CustomerAccountShell>
  );
}

export default function CustomerTicketsPage() {
  return (
    <AuthGuard portal={AuthPortal.Customer} allowedRoles={[RoleCode.Customer]} preserveReturnUrl>
      <CustomerTicketsContent />
    </AuthGuard>
  );
}
