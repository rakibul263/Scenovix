'use client';

import { type BookingStatusValue, formatMoney } from '@scenovix/shared';
import { ArrowRight, CalendarClock, MapPin, Ticket } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';

import { BookingStatusBadge, PaymentStatusBadge } from '@/components/checkout/booking-status-badge';
import { CustomerAccountShell } from '@/components/customer/customer-account-shell';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { useCustomerBookings } from '@/hooks/use-customer-bookings';

const STATUS_FILTERS: Array<{ value: '' | BookingStatusValue; label: string }> = [
  { value: '', label: 'All Bookings' },
  { value: 'CONFIRMED', label: 'Confirmed' },
  { value: 'PENDING', label: 'Awaiting Payment' },
  { value: 'FAILED', label: 'Failed' },
  { value: 'EXPIRED', label: 'Expired' },
  { value: 'CANCELLED', label: 'Cancelled' },
  { value: 'REFUNDED', label: 'Refunded' },
];

function formatDate(iso: string, tz: string): string {
  try {
    return new Intl.DateTimeFormat('en-US', {
      timeZone: tz || 'UTC',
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

export default function CustomerBookingsHistoryPage() {
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState<'' | BookingStatusValue>('');

  const query = useCustomerBookings({
    page,
    limit: 10,
    status: statusFilter || undefined,
  });

  const items = query.data?.items ?? [];
  const meta = query.data?.meta;

  return (
    <CustomerAccountShell
      title="My Bookings"
      description="Inspect active checkouts, confirmed cinema reservations, and historical receipts."
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            {STATUS_FILTERS.map((opt) => (
              <Button
                key={opt.label}
                type="button"
                size="xs"
                variant={statusFilter === opt.value ? 'default' : 'outline'}
                onClick={() => {
                  setPage(1);
                  setStatusFilter(opt.value);
                }}
              >
                {opt.label}
              </Button>
            ))}
          </div>
        </div>

        {query.isLoading ? (
          <div className="space-y-3">
            {[1, 2, 3].map((n) => (
              <div key={n} className="bg-muted/60 h-28 animate-pulse rounded-xl" />
            ))}
          </div>
        ) : items.length === 0 ? (
          <Card>
            <CardContent className="flex flex-col items-center gap-3 py-14 text-center">
              <Ticket className="text-muted-foreground h-9 w-9" aria-hidden="true" />
              <div className="space-y-1">
                <p className="text-base font-semibold">No matching bookings found</p>
                <p className="text-muted-foreground text-xs">
                  When you reserve seats and create a booking, every reservation state appears here.
                </p>
              </div>
              <Button type="button" size="sm" asChild>
                <Link href="/movies">
                  Browse Movies &amp; Showtimes
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </Button>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-3">
            {items.map((booking) => (
              <Card key={booking.id}>
                <CardContent className="flex flex-col justify-between gap-4 py-5 sm:flex-row sm:items-center">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold">
                        {booking.bookingReference}
                      </span>
                      <BookingStatusBadge status={booking.status} />
                      <PaymentStatusBadge status={booking.paymentStatus} />
                    </div>
                    <p className="text-base font-bold">{booking.movieTitle}</p>
                    <div className="text-muted-foreground flex flex-wrap gap-x-4 gap-y-1 text-xs">
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="text-primary h-3.5 w-3.5" aria-hidden="true" />
                        {booking.branchName} · {booking.cinemaName} ({booking.screenName})
                      </span>
                      <span className="inline-flex items-center gap-1 font-mono">
                        <CalendarClock className="text-primary h-3.5 w-3.5" aria-hidden="true" />
                        {formatDate(booking.showtimeStart, booking.branchTimezone)}
                      </span>
                    </div>
                    <p className="text-xs">
                      Seats:{' '}
                      <span className="font-mono font-semibold">
                        {booking.seatLabels.join(', ')}
                      </span>
                    </p>
                  </div>

                  <div className="flex shrink-0 flex-col items-start gap-2 sm:items-end">
                    <p className="font-mono text-base font-bold">
                      {formatMoney(booking.totalAmount, booking.currency)}
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {booking.status === 'PENDING' ? (
                        <Button type="button" size="xs" asChild>
                          <Link href={`/checkout/${booking.id}`}>Complete Payment</Link>
                        </Button>
                      ) : null}
                      <Button type="button" size="xs" variant="outline" asChild>
                        <Link href={`/account/bookings/${booking.id}`}>
                          View Details
                          <ArrowRight className="h-3 w-3" aria-hidden="true" />
                        </Link>
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}

            {meta && meta.totalPages > 1 ? (
              <div className="flex items-center justify-between pt-2 text-xs">
                <span className="text-muted-foreground">
                  Page {meta.page} of {meta.totalPages} ({meta.totalItems} total)
                </span>
                <div className="flex gap-2">
                  <Button
                    type="button"
                    size="xs"
                    variant="outline"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                  >
                    Previous
                  </Button>
                  <Button
                    type="button"
                    size="xs"
                    variant="outline"
                    disabled={page >= meta.totalPages}
                    onClick={() => setPage((p) => p + 1)}
                  >
                    Next
                  </Button>
                </div>
              </div>
            ) : null}
          </div>
        )}
      </div>
    </CustomerAccountShell>
  );
}
