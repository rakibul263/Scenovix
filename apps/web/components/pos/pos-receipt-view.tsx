'use client';

import { PermissionCode, type PosReceiptDto, type ReceiptPaperWidth } from '@scenovix/shared';
import { Printer, RotateCcw } from 'lucide-react';
import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { usePosMutations } from '@/hooks/use-pos';
import { useAuth } from '@/providers/auth-provider';

function ReferenceBarcodeStrip({ code }: { code: string }) {
  const bars = Array.from(code).flatMap((ch, idx) => {
    const val = ch.charCodeAt(0);
    return [
      { w: (val % 3) + 1, x: idx * 7 },
      { w: ((val >> 2) % 2) + 1, x: idx * 7 + 4 },
    ];
  });
  const totalWidth = Math.max(120, code.length * 7 + 8);

  return (
    <div className="mt-3 flex flex-col items-center">
      <svg
        width={totalWidth}
        height={32}
        viewBox={`0 0 ${totalWidth} 32`}
        className="max-w-full"
        aria-label={`Reference barcode for ${code}`}
      >
        {bars.map((b, i) => (
          <rect key={i} x={b.x} y={2} width={b.w} height={28} fill="#111827" />
        ))}
      </svg>
      <p className="mt-1 text-[10px] tracking-[0.18em] text-zinc-600">{code}</p>
    </div>
  );
}

export function PosReceiptView({ receipt }: { receipt: PosReceiptDto }) {
  const { user } = useAuth();
  const { printReceipt } = usePosMutations();
  const [paperWidth, setPaperWidth] = useState<ReceiptPaperWidth>(receipt.defaultPaperWidth);
  const [reprintReason, setReprintReason] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionMessage, setActionMessage] = useState<string | null>(null);

  const canPrintFirst = user?.permissions.includes(PermissionCode.PosReceiptsPrint) ?? false;
  const canReprint = user?.permissions.includes(PermissionCode.PosReceiptsReprint) ?? false;
  const requiresReprint = receipt.printCount >= 1;
  const canExecutePrint = requiresReprint ? canReprint : canPrintFirst;

  const handlePrint = async () => {
    setActionError(null);
    setActionMessage(null);
    try {
      const updated = await printReceipt.mutateAsync({
        bookingId: receipt.bookingId,
        input: {
          paperWidth,
          isReprint: requiresReprint,
          ...(requiresReprint && reprintReason.trim() ? { reason: reprintReason.trim() } : {}),
        },
      });
      setActionMessage(
        updated.printCount > 1
          ? `Logged Reprint Copy #${updated.printCount} (${paperWidth}) and opened browser print dialog.`
          : `Logged Receipt Copy #1 (${paperWidth}) and opened browser print dialog.`,
      );
      setReprintReason('');
      if (typeof window !== 'undefined' && typeof window.print === 'function') {
        window.print();
      }
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'Unable to log receipt print.');
    }
  };

  const formattedShowtime = receipt.showtimeStart
    ? new Intl.DateTimeFormat('en-US', {
        dateStyle: 'medium',
        timeStyle: 'short',
        timeZone: receipt.branchTimezone || 'UTC',
      }).format(new Date(receipt.showtimeStart))
    : 'Scheduled Screening';

  const formattedIssued = new Intl.DateTimeFormat('en-US', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: receipt.branchTimezone || 'UTC',
  }).format(new Date(receipt.issuedAt));

  return (
    <div className="space-y-6">
      <div className="no-print flex flex-wrap items-center justify-between gap-4 rounded-xl border border-zinc-800 bg-zinc-900/70 p-4">
        <div className="space-y-1">
          <p className="text-sm font-medium text-white">
            Receipt #{receipt.receiptNumber} · Copy Count: {receipt.printCount}
          </p>
          <p className="text-xs text-zinc-400">
            Uses browser thermal/page print CSS. Direct USB ESC/POS spoolers require an optional
            local print agent.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(['80mm', '58mm', 'A4'] as const).map((size) => (
            <Button
              key={size}
              type="button"
              size="sm"
              variant={paperWidth === size ? 'default' : 'outline'}
              onClick={() => setPaperWidth(size)}
            >
              {size}
            </Button>
          ))}
        </div>
      </div>

      {requiresReprint && (
        <div className="no-print rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-xs text-amber-200">
          <p className="font-medium">
            Original copy already printed ({receipt.printCount} copy/copies logged). Reprinting
            requires supervisor authorization (`pos.receipts.reprint`).
          </p>
          {canReprint && (
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={reprintReason}
                onChange={(e) => setReprintReason(e.target.value)}
                placeholder="Reprint reason (e.g., paper jam or customer copy)"
                className="h-9 min-w-64 flex-1 rounded-md border border-zinc-700 bg-zinc-950 px-3 text-xs text-white"
              />
            </div>
          )}
        </div>
      )}

      {actionError && (
        <div className="no-print rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-2 text-xs text-rose-200">
          {actionError}
        </div>
      )}
      {actionMessage && (
        <div className="no-print rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-2 text-xs text-emerald-200">
          {actionMessage}
        </div>
      )}

      <div className="no-print flex flex-wrap gap-3">
        <Button
          type="button"
          onClick={handlePrint}
          disabled={!canExecutePrint || printReceipt.isPending}
          className="gap-2"
        >
          {requiresReprint ? <RotateCcw className="h-4 w-4" /> : <Printer className="h-4 w-4" />}
          {printReceipt.isPending
            ? 'Logging print...'
            : requiresReprint
              ? `Reprint Copy #${receipt.printCount + 1}`
              : 'Print Receipt'}
        </Button>
      </div>

      <div
        data-paper-width={paperWidth}
        className={`pos-receipt-printable mx-auto rounded-lg border border-zinc-300 bg-white p-5 font-mono text-zinc-950 shadow-sm ${
          paperWidth === '58mm'
            ? 'max-w-[260px] text-[11px]'
            : paperWidth === '80mm'
              ? 'max-w-[340px] text-xs'
              : 'max-w-[680px] text-sm'
        }`}
      >
        <div className="border-b border-dashed border-zinc-400 pb-3 text-center">
          <p className="text-base font-bold tracking-wide uppercase">SCENOVIX CINEMA</p>
          <p className="font-semibold">{receipt.branchName}</p>
          {receipt.branchAddress && (
            <p className="text-[11px] text-zinc-600">{receipt.branchAddress}</p>
          )}
          {receipt.branchPhone && (
            <p className="text-[11px] text-zinc-600">Tel: {receipt.branchPhone}</p>
          )}
          <p className="mt-1 inline-block rounded bg-zinc-900 px-2 py-0.5 text-[10px] font-semibold text-white">
            {receipt.printCount > 1
              ? `REPRINT COPY #${receipt.printCount}`
              : 'COUNTER SALES RECEIPT'}
          </p>
        </div>

        <div className="space-y-1 border-b border-dashed border-zinc-400 py-3 text-[11px]">
          <div className="flex justify-between gap-2">
            <span>Receipt #:</span>
            <span className="font-semibold">{receipt.receiptNumber}</span>
          </div>
          <div className="flex justify-between gap-2">
            <span>Booking Ref:</span>
            <span className="font-semibold">{receipt.bookingReference}</span>
          </div>
          <div className="flex justify-between gap-2">
            <span>Issued:</span>
            <span>{formattedIssued}</span>
          </div>
          <div className="flex justify-between gap-2">
            <span>Terminal:</span>
            <span>{receipt.terminalCode ?? 'Counter'}</span>
          </div>
          <div className="flex justify-between gap-2">
            <span>Cashier:</span>
            <span>{receipt.cashierName ?? 'Staff'}</span>
          </div>
          <div className="flex justify-between gap-2">
            <span>Guest:</span>
            <span>{receipt.customerName ?? 'Walk-in Guest'}</span>
          </div>
        </div>

        <div className="border-b border-dashed border-zinc-400 py-3">
          <p className="text-sm font-bold">{receipt.movieTitle}</p>
          <p className="text-[11px] text-zinc-700">
            {receipt.cinemaName} · {receipt.screenName}
          </p>
          <p className="text-[11px] text-zinc-700">{formattedShowtime}</p>
        </div>

        <div className="space-y-1.5 border-b border-dashed border-zinc-400 py-3">
          <p className="text-[11px] font-bold text-zinc-700 uppercase">
            Tickets ({receipt.seats.length})
          </p>
          {receipt.seats.map((s) => (
            <div key={s.seatLabel} className="flex justify-between gap-2 tabular-nums">
              <span>
                Seat {s.seatLabel} ({s.categoryName})
              </span>
              <span>
                {receipt.currency} {s.finalPrice}
              </span>
            </div>
          ))}
        </div>

        <div className="space-y-1 border-b border-dashed border-zinc-400 py-3 tabular-nums">
          <div className="flex justify-between">
            <span>Subtotal</span>
            <span>
              {receipt.currency} {receipt.subtotal}
            </span>
          </div>
          {Number(receipt.discountAmount) > 0 && (
            <div className="flex justify-between">
              <span>Discount</span>
              <span>
                -{receipt.currency} {receipt.discountAmount}
              </span>
            </div>
          )}
          <div className="flex justify-between">
            <span>Service Fee</span>
            <span>
              {receipt.currency} {receipt.serviceFeeAmount}
            </span>
          </div>
          <div className="flex justify-between">
            <span>Tax</span>
            <span>
              {receipt.currency} {receipt.taxAmount}
            </span>
          </div>
          <div className="flex justify-between border-t border-zinc-300 pt-1 text-sm font-bold">
            <span>TOTAL</span>
            <span>
              {receipt.currency} {receipt.totalAmount}
            </span>
          </div>
        </div>

        <div className="space-y-1 border-b border-dashed border-zinc-400 py-3 text-[11px] tabular-nums">
          <div className="flex justify-between">
            <span>Method</span>
            <span className="font-semibold">{receipt.paymentMethod ?? 'CASH'}</span>
          </div>
          <div className="flex justify-between">
            <span>Payment Status</span>
            <span>{receipt.paymentStatus}</span>
          </div>
          {receipt.amountTendered && (
            <div className="flex justify-between">
              <span>Amount Tendered</span>
              <span>
                {receipt.currency} {receipt.amountTendered}
              </span>
            </div>
          )}
          {receipt.changeGiven && (
            <div className="flex justify-between font-semibold">
              <span>Change Given</span>
              <span>
                {receipt.currency} {receipt.changeGiven}
              </span>
            </div>
          )}
        </div>

        <div className="pt-3 text-center">
          <ReferenceBarcodeStrip code={receipt.bookingReference} />
          <p className="mt-2 text-[11px] text-zinc-700">{receipt.footerNote}</p>
        </div>
      </div>

      {receipt.printHistory.length > 0 && (
        <div className="no-print rounded-xl border border-zinc-800 bg-zinc-900/60 p-4">
          <h3 className="text-sm font-semibold text-white">Print Audit History</h3>
          <div className="mt-2 space-y-2 text-xs text-zinc-300">
            {receipt.printHistory.map((log) => (
              <div
                key={log.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-zinc-800 bg-zinc-950/60 px-3 py-2"
              >
                <span>
                  Copy #{log.copyNumber} ({log.isReprint ? 'Reprint' : 'Original'}) ·{' '}
                  {log.paperWidth} · {log.printedByName ?? 'Staff'}
                </span>
                <span className="text-zinc-400">
                  {new Date(log.printedAt).toLocaleString()}
                  {log.reason ? ` — ${log.reason}` : ''}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
