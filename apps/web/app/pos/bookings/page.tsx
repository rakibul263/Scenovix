'use client';

import { formatMoney } from '@scenovix/shared';
import { Search } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';

import { PosBookingStatusBadge, PosPaymentStatusBadge } from '@/components/pos/pos-status-badges';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { usePosSalesList } from '@/hooks/use-pos';

export default function PosBookingsLookupPage() {
  const [search, setSearch] = useState('');
  const [channel, setChannel] = useState('');
  const [page, setPage] = useState(1);

  const { data, isLoading } = usePosSalesList({
    page,
    limit: 20,
    ...(channel ? { channel } : {}),
    ...(search.trim() ? { search: search.trim() } : {}),
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white">Branch Booking Lookup</h1>
        <p className="text-sm text-zinc-400">
          Search both Online website bookings and POS counter bookings belonging to your branch.
        </p>
      </div>

      <div className="flex flex-wrap gap-3 rounded-xl border border-zinc-800 bg-zinc-900/60 p-4">
        <div className="relative min-w-64 flex-1">
          <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-zinc-500" />
          <Input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search booking reference (SCX-...), phone, or guest name..."
            className="bg-zinc-950 pl-9"
          />
        </div>
        <select
          value={channel}
          onChange={(e) => {
            setChannel(e.target.value);
            setPage(1);
          }}
          className="h-10 rounded-md border border-zinc-700 bg-zinc-950 px-3 text-sm text-white"
          aria-label="Filter by channel"
        >
          <option value="">All Channels (Online + POS)</option>
          <option value="ONLINE">Online Only</option>
          <option value="POS">POS Counter Only</option>
        </select>
      </div>

      <div className="overflow-x-auto rounded-xl border border-zinc-800 bg-zinc-900/60">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-zinc-800 text-zinc-400">
            <tr>
              <th className="px-4 py-3 font-medium">Reference</th>
              <th className="px-4 py-3 font-medium">Channel</th>
              <th className="px-4 py-3 font-medium">Guest & Showtime</th>
              <th className="px-4 py-3 font-medium">Total</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 text-right font-medium">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-800/80">
            {isLoading ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-zinc-400">
                  Searching branch bookings...
                </td>
              </tr>
            ) : !data || data.items.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-zinc-400">
                  No matching bookings found in your branch.
                </td>
              </tr>
            ) : (
              data.items.map((item) => (
                <tr key={item.bookingId} className="hover:bg-zinc-900/90">
                  <td className="px-4 py-3 font-mono font-semibold text-white">
                    {item.bookingReference}
                  </td>
                  <td className="px-4 py-3">
                    <Badge className="border-zinc-700 bg-zinc-950 text-zinc-200">
                      {item.cashierShiftId ? 'POS' : 'ONLINE'}
                    </Badge>
                  </td>
                  <td className="px-4 py-3">
                    <p className="text-zinc-100">{item.customerName ?? 'Walk-in Guest'}</p>
                    <p className="text-[11px] text-zinc-400">
                      {item.movieTitle} · Seats: {item.seatLabels.join(', ')}
                    </p>
                  </td>
                  <td className="px-4 py-3 font-semibold text-white tabular-nums">
                    {formatMoney(item.amountPaid, item.currency)}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap gap-1">
                      <PosBookingStatusBadge status={item.status} />
                      <PosPaymentStatusBadge status={item.paymentStatus} />
                    </div>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Button asChild size="sm" variant="outline" className="h-7 px-2.5 text-[11px]">
                      <Link href={`/pos/bookings/${item.bookingId}`}>Inspect</Link>
                    </Button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
