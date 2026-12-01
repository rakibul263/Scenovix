'use client';

import { useSearchParams } from 'next/navigation';
import { Suspense } from 'react';

import { PosSeatMapSale } from '@/components/pos/pos-seat-map-sale';

function PosNewSaleInner() {
  const searchParams = useSearchParams();
  const initialShowtimeId = searchParams.get('showtimeId') ?? undefined;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white">Counter Ticket Sale</h1>
        <p className="text-sm text-zinc-400">
          Select seats on the unified auditorium map, apply promos, and settle via cash drawer or
          card/MFS gateway.
        </p>
      </div>
      <PosSeatMapSale initialShowtimeId={initialShowtimeId} />
    </div>
  );
}

export default function PosNewSalePage() {
  return (
    <Suspense
      fallback={
        <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-8 text-sm text-zinc-400">
          Loading counter sales desk...
        </div>
      }
    >
      <PosNewSaleInner />
    </Suspense>
  );
}
