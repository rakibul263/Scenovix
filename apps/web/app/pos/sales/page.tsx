'use client';

import { formatMoney } from '@scenovix/shared';
import { Printer, Search } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';

import { PosBookingStatusBadge, PosPaymentStatusBadge } from '@/components/pos/pos-status-badges';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { usePosSalesList } from '@/hooks/use-pos';

export default function PosSalesListPage() {
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('');
  const [page, setPage] = useState(1);

  const { data, isLoading } = usePosSalesList({
    page,
    limit: 20,
    channel: 'POS',
    ...(search.trim() ? { search: search.trim() } : {}),
    ...(status ? { status } : {}),
    ...(paymentMethod ? { paymentMethod } : {}),
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white">Counter Sales History</h1>
          <p className="text-sm text-zinc-400">
            Branch POS ticket sales, tender amounts, and printable receipts.
          </p>
        </div>
        <Button asChild>
          <Link href="/pos/sales/new">New Counter Sale</Link>
        </Button>
      </div>

      <div className="grid gap-3 rounded-xl border border-zinc-800 bg-zinc-900/60 p-4 sm:grid-cols-4">
        <div className="relative sm:col-span-2">
          <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-zinc-500" />
          <Input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Booking ref, receipt #, guest, or movie..."
            className="bg-zinc-950 pl-9"
          />
        </div>
        <select
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setPage(1);
          }}
          className="h-10 rounded-md border border-zinc-700 bg-zinc-950 px-3 text-sm text-white"
          aria-label="Filter by booking status"
        >
          <option value="">All Statuses</option>
          <option value="CONFIRMED">Confirmed</option>
          <option value="PENDING">Pending</option>
          <option value="REFUNDED">Refunded</option>
          <option value="PARTIALLY_REFUNDED">Partially Refunded</option>
          <option value="CANCELLED">Cancelled</option>
        </select>
        <select
          value={paymentMethod}
          onChange={(e) => {
            setPaymentMethod(e.target.value);
            setPage(1);
          }}
          className="h-10 rounded-md border border-zinc-700 bg-zinc-950 px-3 text-sm text-white"
          aria-label="Filter by payment method"
        >
          <option value="">All Methods</option>
          <option value="CASH">Cash</option>
          <option value="CARD">Card</option>
          <option value="BKASH">bKash</option>
          <option value="NAGAD">Nagad</option>
          <option value="STRIPE">Stripe</option>
        </select>
      </div>

      <div className="overflow-x-auto rounded-xl border border-zinc-800 bg-zinc-900/60">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-zinc-800 text-zinc-400">
            <tr>
              <th className="px-4 py-3 font-medium">Reference / Receipt</th>
              <th className="px-4 py-3 font-medium">Movie & Seats</th>
              <th className="px-4 py-3 font-medium">Payment</th>
              <th className="px-4 py-3 font-medium">Total</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 text-right font-medium">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-800/80">
            {isLoading ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-zinc-400">
                  Loading counter sales...
                </td>
              </tr>
            ) : !data || data.items.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-zinc-400">
                  No POS counter sales found.
                </td>
              </tr>
            ) : (
              data.items.map((sale) => (
                <tr key={sale.bookingId} className="hover:bg-zinc-900/90">
                  <td className="px-4 py-3">
                    <p className="font-mono font-semibold text-white">{sale.bookingReference}</p>
                    <p className="text-[11px] text-zinc-400">{sale.receiptNumber ?? '—'}</p>
                  </td>
                  <td className="px-4 py-3">
                    <p className="font-medium text-zinc-100">{sale.movieTitle}</p>
                    <p className="text-[11px] text-zinc-400">
                      {sale.seatLabels.join(', ')} · {sale.terminalCode ?? 'POS'} ·{' '}
                      {sale.cashierName ?? 'Staff'}
                    </p>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-col gap-1">
                      <span className="font-medium text-zinc-200">{sale.paymentMethod ?? '—'}</span>
                      <PosPaymentStatusBadge status={sale.paymentStatus} />
                    </div>
                  </td>
                  <td className="px-4 py-3 font-semibold text-white tabular-nums">
                    {formatMoney(sale.amountPaid, sale.currency)}
                    {sale.changeGiven && (
                      <p className="text-[11px] font-normal text-zinc-400">
                        Change {formatMoney(sale.changeGiven, sale.currency)}
                      </p>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <PosBookingStatusBadge status={sale.status} />
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex gap-2">
                      <Button
                        asChild
                        size="sm"
                        variant="outline"
                        className="h-7 px-2.5 text-[11px]"
                      >
                        <Link href={`/pos/sales/${sale.bookingId}`}>Details</Link>
                      </Button>
                      <Button
                        asChild
                        size="sm"
                        variant="ghost"
                        className="h-7 gap-1 px-2 text-[11px]"
                      >
                        <Link href={`/pos/receipts?bookingId=${sale.bookingId}`}>
                          <Printer className="h-3 w-3" />
                          Receipt
                        </Link>
                      </Button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {data && data.meta.totalPages > 1 && (
        <div className="flex items-center justify-between text-xs text-zinc-400">
          <span>
            Page {data.meta.page} of {data.meta.totalPages} ({data.meta.totalItems} sales)
          </span>
          <div className="flex gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
            >
              Previous
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={page >= data.meta.totalPages}
              onClick={() => setPage((p) => p + 1)}
            >
              Next
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
