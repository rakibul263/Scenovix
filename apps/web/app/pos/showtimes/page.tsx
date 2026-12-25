'use client';

import { formatMoney } from '@scenovix/shared';
import { Film, Search, Ticket } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { usePosShowtimes } from '@/hooks/use-pos';

export default function PosShowtimesPage() {
  const [search, setSearch] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  const { data, isLoading } = usePosShowtimes({
    ...(search.trim() ? { search: search.trim() } : {}),
    ...(dateFilter ? { date: dateFilter } : {}),
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white">Branch Showtimes</h1>
          <p className="text-sm text-zinc-400">
            Live seat availability synchronized across Online and Branch POS channels.
          </p>
        </div>
        <Button asChild>
          <Link href="/pos/sales/new">Counter Desk</Link>
        </Button>
      </div>

      <div className="flex flex-wrap gap-3 rounded-xl border border-zinc-800 bg-zinc-900/60 p-4">
        <div className="relative min-w-64 flex-1">
          <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-zinc-500" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search movie, cinema, or screen..."
            className="bg-zinc-950 pl-9"
          />
        </div>
        <Input
          type="date"
          value={dateFilter}
          onChange={(e) => setDateFilter(e.target.value)}
          className="w-44 bg-zinc-950"
        />
      </div>

      {isLoading ? (
        <div className="rounded-xl border border-zinc-800 bg-zinc-900/40 p-8 text-sm text-zinc-400">
          Loading branch showtimes...
        </div>
      ) : !data || data.showtimes.length === 0 ? (
        <div className="rounded-xl border border-zinc-800 bg-zinc-900/40 p-8 text-center text-sm text-zinc-400">
          No published showtimes matched your filters.
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {data.showtimes.map((st) => (
            <div
              key={st.id}
              className="flex flex-col justify-between rounded-xl border border-zinc-800 bg-zinc-900/60 p-5"
            >
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <h2 className="flex items-center gap-2 text-base font-semibold text-white">
                    <Film className="h-4 w-4 text-rose-400" />
                    {st.movieTitle}
                  </h2>
                  <span className="rounded border border-zinc-700 bg-zinc-950 px-2 py-0.5 text-[11px] text-zinc-300">
                    {st.language}
                  </span>
                </div>
                <p className="text-xs text-zinc-400">
                  {st.cinemaName} · {st.screenName} ({st.screenType})
                </p>
                <p className="text-xs font-medium text-zinc-200">
                  {new Date(st.startTime).toLocaleString()}
                </p>
                <div className="flex flex-wrap gap-3 pt-1 text-xs tabular-nums">
                  <span className="text-emerald-300">Avail: {st.availableSeatCount}</span>
                  <span className="text-amber-300">Held: {st.heldSeatCount}</span>
                  <span className="text-zinc-400">Sold: {st.soldSeatCount}</span>
                </div>
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-zinc-800 pt-3">
                <span className="text-xs text-zinc-400 tabular-nums">
                  Base {formatMoney(st.basePrice, st.pricingCurrency)}
                </span>
                <Button asChild size="sm" className="gap-1.5">
                  <Link href={`/pos/sales/new?showtimeId=${st.id}`}>
                    <Ticket className="h-3.5 w-3.5" />
                    Sell Tickets
                  </Link>
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
