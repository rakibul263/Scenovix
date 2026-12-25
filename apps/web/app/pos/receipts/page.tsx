'use client';

import { formatMoney } from '@scenovix/shared';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense } from 'react';

import { PosReceiptView } from '@/components/pos/pos-receipt-view';
import { Button } from '@/components/ui/button';
import { usePosReceipt, usePosSalesList } from '@/hooks/use-pos';

function PosReceiptsInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const selectedBookingId = searchParams.get('bookingId');

  const recentSalesQuery = usePosSalesList({ page: 1, limit: 10, status: 'CONFIRMED' });
  const effectiveBookingId =
    selectedBookingId ?? recentSalesQuery.data?.items[0]?.bookingId ?? null;

  const receiptQuery = usePosReceipt(effectiveBookingId);

  return (
    <div className="space-y-6">
      <div className="no-print flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white">POS Receipt Printing & Reprint</h1>
          <p className="text-sm text-zinc-400">
            Thermal 80mm / 58mm and A4 print-ready ticket receipts with copy audit tracking.
          </p>
        </div>
        {recentSalesQuery.data && recentSalesQuery.data.items.length > 0 && (
          <select
            value={effectiveBookingId ?? ''}
            onChange={(e) => {
              if (e.target.value) {
                router.replace(`/pos/receipts?bookingId=${e.target.value}`);
              }
            }}
            className="h-10 rounded-md border border-zinc-700 bg-zinc-950 px-3 text-xs text-white"
            aria-label="Select recent sale receipt"
          >
            {recentSalesQuery.data.items.map((s) => (
              <option key={s.bookingId} value={s.bookingId}>
                {s.receiptNumber ?? s.bookingReference} — {s.movieTitle} (
                {formatMoney(s.amountPaid, s.currency)})
              </option>
            ))}
          </select>
        )}
      </div>

      {!effectiveBookingId ? (
        <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-8 text-center text-sm text-zinc-400">
          No confirmed sales receipts available yet. Complete a counter sale first.
          <div className="mt-4">
            <Button onClick={() => router.push('/pos/sales/new')}>Go to Counter Sale</Button>
          </div>
        </div>
      ) : receiptQuery.isLoading ? (
        <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-8 text-sm text-zinc-400">
          Loading receipt layout...
        </div>
      ) : receiptQuery.error || !receiptQuery.data ? (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-6 text-sm text-rose-200">
          {receiptQuery.error instanceof Error
            ? receiptQuery.error.message
            : 'Unable to load receipt.'}
        </div>
      ) : (
        <PosReceiptView receipt={receiptQuery.data} />
      )}
    </div>
  );
}

export default function PosReceiptsPage() {
  return (
    <Suspense
      fallback={
        <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-8 text-sm text-zinc-400">
          Loading receipt desk...
        </div>
      }
    >
      <PosReceiptsInner />
    </Suspense>
  );
}
