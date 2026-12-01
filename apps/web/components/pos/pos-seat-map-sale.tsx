'use client';

import {
  formatMinorUnitsToDecimal,
  parseDecimalToMinorUnits,
  type PaymentMethodValue,
  type PosCreateSaleResponseDto,
  type PosSaleQuoteResponseDto,
  type SeatHoldGroupDto,
  subtractMinorUnits,
} from '@scenovix/shared';
import {
  AlertCircle,
  Banknote,
  CheckCircle2,
  Clock,
  CreditCard,
  Printer,
  RefreshCw,
  Ticket,
  Trash2,
} from 'lucide-react';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';

import { SeatLegend } from '@/components/seat-map/seat-legend';
import { SeatMap } from '@/components/seat-map/seat-map';
import {
  buildSeatLookupAndOrderedIds,
  isSeatSelectableByCustomer,
  resolveCustomerSeatVisualState,
} from '@/components/seat-map/seat-map-adapter';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useNetworkStatus } from '@/hooks/use-network-status';
import {
  usePosActiveShift,
  usePosMutations,
  usePosShowtimes,
  usePosShowtimeSeatMap,
} from '@/hooks/use-pos';
import { useSeatMapRealtime } from '@/hooks/use-seat-map-realtime';
import { useAuth } from '@/providers/auth-provider';

export function PosSeatMapSale({ initialShowtimeId }: { initialShowtimeId?: string }) {
  const { accessToken } = useAuth();
  const { isOnline } = useNetworkStatus();
  const activeShiftQuery = usePosActiveShift();
  const showtimesQuery = usePosShowtimes();
  const { holdSeats, releaseHold, quoteSale, createSale, verifySalePayment } = usePosMutations();

  const [selectedShowtimeId, setSelectedShowtimeId] = useState<string>(initialShowtimeId ?? '');
  const [selectedSeatIds, setSelectedSeatIds] = useState<string[]>([]);
  const [inspectedSeatId, setInspectedSeatId] = useState<string | null>(null);
  const [activeHold, setActiveHold] = useState<SeatHoldGroupDto | null>(null);
  const [quote, setQuote] = useState<PosSaleQuoteResponseDto | null>(null);
  const [promoCode, setPromoCode] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethodValue>('CASH');
  const [amountTendered, setAmountTendered] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [posNotes, setPosNotes] = useState('');
  const [completedSale, setCompletedSale] = useState<PosCreateSaleResponseDto | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const showtimesList = showtimesQuery.data?.showtimes ?? [];
  const effectiveShowtimeId = selectedShowtimeId || showtimesList[0]?.id || '';

  const seatMapQuery = usePosShowtimeSeatMap(effectiveShowtimeId || null);

  const seatMapRealtimeKey = useMemo(
    () => ['pos', 'showtime', 'seat-map', effectiveShowtimeId] as const,
    [effectiveShowtimeId],
  );

  const handleReconcile = useCallback(() => {
    void seatMapQuery.refetch();
  }, [seatMapQuery]);

  const { status: seatSocketStatus } = useSeatMapRealtime({
    showtimeId: effectiveShowtimeId,
    accessToken,
    initialInventoryVersion: seatMapQuery.data?.showtime.inventoryVersion,
    queryKey: seatMapRealtimeKey,
    onReconcile: handleReconcile,
  });

  useEffect(() => {
    if (!activeHold) return;
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [activeHold]);

  const holdRemainingSeconds = useMemo(() => {
    if (!activeHold) return 0;
    return Math.max(0, Math.floor((new Date(activeHold.expiresAt).getTime() - nowMs) / 1000));
  }, [activeHold, nowMs]);

  const myHeldSeatIds = useMemo(() => {
    if (!activeHold || activeHold.showtimeId !== effectiveShowtimeId) {
      return new Set<string>();
    }
    return new Set(activeHold.seats.map((s) => s.seatId));
  }, [activeHold, effectiveShowtimeId]);

  const selectedSet = useMemo(() => new Set(selectedSeatIds), [selectedSeatIds]);

  const adapted = useMemo(() => {
    if (!seatMapQuery.data) return null;
    return buildSeatLookupAndOrderedIds(seatMapQuery.data, {
      selectedSeatIds: selectedSet,
      myHeldSeatIds,
    });
  }, [seatMapQuery.data, selectedSet, myHeldSeatIds]);

  const seatStateById = useMemo(() => {
    const map = new Map<string, ReturnType<typeof resolveCustomerSeatVisualState>>();
    if (!adapted) return map;
    for (const [seatId, entry] of adapted.seatById.entries()) {
      map.set(
        seatId,
        resolveCustomerSeatVisualState(entry.seat, {
          selectedSeatIds: selectedSet,
          myHeldSeatIds,
        }),
      );
    }
    return map;
  }, [adapted, myHeldSeatIds, selectedSet]);

  const activeShift = activeShiftQuery.data?.shift ?? null;
  const currency = quote?.breakdown.currency ?? showtimesQuery.data?.branchCurrency ?? 'USD';

  const totalDueDecimal = quote?.breakdown.totalAmount ?? '0.00';

  const cashPreview = useMemo(() => {
    if (paymentMethod !== 'CASH' || !quote) {
      return null;
    }
    try {
      const dueMinor = parseDecimalToMinorUnits(totalDueDecimal);
      if (!amountTendered.trim()) {
        return { isSufficient: dueMinor === 0n, changeDecimal: '0.00' };
      }
      const tenderedMinor = parseDecimalToMinorUnits(amountTendered);
      if (tenderedMinor < dueMinor) {
        return { isSufficient: false, changeDecimal: '0.00' };
      }
      return {
        isSufficient: true,
        changeDecimal: formatMinorUnitsToDecimal(subtractMinorUnits(tenderedMinor, dueMinor)),
      };
    } catch {
      return { isSufficient: false, changeDecimal: '0.00' };
    }
  }, [amountTendered, paymentMethod, quote, totalDueDecimal]);

  const handleShowtimeChange = (nextId: string) => {
    setSelectedShowtimeId(nextId);
    setSelectedSeatIds([]);
    setActiveHold(null);
    setQuote(null);
    setCompletedSale(null);
    setActionError(null);
  };

  const handleToggleSeat = (seatId: string) => {
    if (!adapted) return;
    const entry = adapted.seatById.get(seatId);
    if (!entry) return;
    const state = seatStateById.get(seatId);
    if (!state || !isSeatSelectableByCustomer(state)) return;

    setSelectedSeatIds((prev) =>
      prev.includes(seatId) ? prev.filter((id) => id !== seatId) : [...prev, seatId],
    );
  };

  const runQuoteForHold = async (hold: SeatHoldGroupDto, nextPromo?: string) => {
    const quoted = await quoteSale.mutateAsync({
      holdGroupId: hold.holdGroupId,
      showtimeId: hold.showtimeId,
      ...(nextPromo?.trim() ? { promoCode: nextPromo.trim().toUpperCase() } : {}),
    });
    setQuote(quoted);
    if (!amountTendered) {
      setAmountTendered(quoted.breakdown.totalAmount);
    }
  };

  const handleHoldSelectedSeats = async () => {
    if (!effectiveShowtimeId || selectedSeatIds.length === 0) return;
    setActionError(null);
    setCompletedSale(null);
    try {
      const hold = await holdSeats.mutateAsync({
        showtimeId: effectiveShowtimeId,
        seatIds: selectedSeatIds,
        idempotencyKey: crypto.randomUUID(),
      });
      setActiveHold(hold);
      setSelectedSeatIds([]);
      await runQuoteForHold(hold, promoCode);
      await seatMapQuery.refetch();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to lock selected seats.');
    }
  };

  const handleReleaseCurrentHold = async () => {
    if (!activeHold) return;
    setActionError(null);
    try {
      await releaseHold.mutateAsync({
        holdId: activeHold.holdGroupId,
        idempotencyKey: crypto.randomUUID(),
      });
      setActiveHold(null);
      setQuote(null);
      await seatMapQuery.refetch();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to release held seats.');
    }
  };

  const handleApplyPromo = async () => {
    if (!activeHold) return;
    setActionError(null);
    try {
      await runQuoteForHold(activeHold, promoCode);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Promo code could not be applied.');
    }
  };

  const handleCompleteSale = async () => {
    if (!activeHold || !activeShift || !isOnline) return;
    setActionError(null);
    try {
      const created = await createSale.mutateAsync({
        idempotencyKey: crypto.randomUUID(),
        input: {
          holdGroupId: activeHold.holdGroupId,
          showtimeId: activeHold.showtimeId,
          terminalId: activeShift.terminalId,
          paymentMethod,
          ...(paymentMethod === 'CASH' ? { amountTendered: amountTendered.trim() } : {}),
          ...(promoCode.trim() ? { promoCode: promoCode.trim().toUpperCase() } : {}),
          ...(customerName.trim() ? { customerName: customerName.trim() } : {}),
          ...(customerPhone.trim() ? { customerPhone: customerPhone.trim() } : {}),
          ...(customerEmail.trim() ? { customerEmail: customerEmail.trim() } : {}),
          ...(posNotes.trim() ? { posNotes: posNotes.trim() } : {}),
          customerOrigin: typeof window !== 'undefined' ? window.location.origin : undefined,
        },
      });
      setCompletedSale(created);
      setActiveHold(null);
      setQuote(null);
      setSelectedSeatIds([]);
      await seatMapQuery.refetch();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to complete POS sale.');
    }
  };

  const handleVerifyExternalSandbox = async () => {
    if (!completedSale) return;
    setActionError(null);
    try {
      const res = await verifySalePayment.mutateAsync({
        bookingId: completedSale.sale.id,
        simulatedOutcome: 'SUCCESS',
      });
      setCompletedSale({
        ...completedSale,
        sale: res.sale,
        paymentActionRequired: !res.verification.verified,
      });
      await seatMapQuery.refetch();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Payment verification failed.');
    }
  };

  const quickCashOptions = useMemo(() => {
    if (!quote) return [];
    const total = Number(quote.breakdown.totalAmount);
    if (!Number.isFinite(total)) return [];
    const roundedTen = Math.ceil(total / 10) * 10;
    const roundedTwenty = Math.ceil(total / 20) * 20;
    const roundedFifty = Math.ceil(total / 50) * 50;
    return Array.from(
      new Set([
        quote.breakdown.totalAmount,
        roundedTen.toFixed(2),
        roundedTwenty.toFixed(2),
        roundedFifty.toFixed(2),
      ]),
    );
  }, [quote]);

  return (
    <div className="space-y-6">
      {!activeShift && !activeShiftQuery.isLoading && (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-amber-500/40 bg-amber-500/10 px-5 py-4">
          <div className="flex items-start gap-3">
            <AlertCircle className="mt-0.5 h-5 w-5 text-amber-300" />
            <div>
              <p className="text-sm font-semibold text-amber-100">
                Cashier Shift Required for Ticket Sales
              </p>
              <p className="text-xs text-amber-200/80">
                You may browse showtimes and preview seat maps, but an active open cashier shift on
                an assigned terminal is required before holding seats and completing sales.
              </p>
            </div>
          </div>
          <Button asChild size="sm">
            <Link href="/pos/shifts/open">Open Cashier Shift</Link>
          </Button>
        </div>
      )}

      {/* Showtime Picker Bar */}
      <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-4">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-72 flex-1 space-y-1.5">
            <Label htmlFor="pos-showtime-select" className="text-xs text-zinc-400">
              Active Branch Showtime
            </Label>
            <select
              id="pos-showtime-select"
              value={effectiveShowtimeId}
              onChange={(e) => handleShowtimeChange(e.target.value)}
              className="flex h-10 w-full rounded-md border border-zinc-700 bg-zinc-950 px-3 text-sm text-white"
            >
              {showtimesList.length === 0 ? (
                <option value="">No published showtimes in this branch</option>
              ) : (
                showtimesList.map((st) => (
                  <option key={st.id} value={st.id}>
                    {st.movieTitle} — {st.cinemaName} ({st.screenName}) ·{' '}
                    {new Date(st.startTime).toLocaleString()} · {st.availableSeatCount} avail
                  </option>
                ))
              )}
            </select>
          </div>
          <div className="flex items-center gap-2">
            <Badge className="border-zinc-700 bg-zinc-950 text-zinc-300">
              Seat Sync: {seatSocketStatus}
            </Badge>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => seatMapQuery.refetch()}
              disabled={seatMapQuery.isFetching}
              className="gap-1.5"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Refresh Map
            </Button>
          </div>
        </div>
      </div>

      {actionError && (
        <div
          role="alert"
          className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-200"
        >
          {actionError}
        </div>
      )}

      {completedSale && (
        <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-emerald-200">
                <CheckCircle2 className="h-5 w-5" />
                <h2 className="text-base font-semibold">
                  {completedSale.paymentActionRequired
                    ? `Pending POS Booking ${completedSale.sale.bookingReference} Created`
                    : `Ticket Sale Confirmed — ${completedSale.sale.bookingReference}`}
                </h2>
              </div>
              <p className="text-xs text-emerald-100/80">
                Receipt #{completedSale.receiptNumber} · Seats:{' '}
                {completedSale.sale.seatLabels.join(', ')} · Total: {completedSale.sale.currency}{' '}
                {completedSale.sale.totalAmount}
                {completedSale.changeGiven
                  ? ` · Tendered: ${completedSale.amountTendered} · Change: ${completedSale.changeGiven}`
                  : ''}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {completedSale.paymentActionRequired && (
                <Button
                  type="button"
                  size="sm"
                  onClick={handleVerifyExternalSandbox}
                  disabled={verifySalePayment.isPending}
                >
                  {verifySalePayment.isPending
                    ? 'Verifying...'
                    : 'Verify Gateway Payment (Sandbox)'}
                </Button>
              )}
              <Button asChild size="sm" variant="default" className="gap-1.5">
                <Link href={`/pos/receipts?bookingId=${completedSale.sale.id}`}>
                  <Printer className="h-4 w-4" />
                  Print Receipt
                </Link>
              </Button>
              <Button asChild size="sm" variant="outline">
                <Link href={`/pos/sales/${completedSale.sale.id}`}>View Sale</Link>
              </Button>
            </div>
          </div>
        </div>
      )}

      <div className="grid gap-6 xl:grid-cols-12">
        {/* Seat Map Area */}
        <div className="space-y-4 rounded-xl border border-zinc-800 bg-zinc-900/50 p-4 xl:col-span-8">
          <SeatLegend categories={seatMapQuery.data?.categories ?? []} />
          {seatMapQuery.isLoading ? (
            <div className="flex h-96 items-center justify-center text-sm text-zinc-400">
              Loading live branch seat map...
            </div>
          ) : adapted && seatMapQuery.data ? (
            <SeatMap
              seatMap={seatMapQuery.data}
              bounds={adapted.bounds}
              seatStateById={seatStateById}
              inspectedSeatId={inspectedSeatId}
              onToggleSeat={handleToggleSeat}
              onInspectSeat={setInspectedSeatId}
            />
          ) : (
            <div className="flex h-64 items-center justify-center text-sm text-zinc-400">
              Select an active showtime to display the auditorium layout.
            </div>
          )}
        </div>

        {/* Counter Checkout Panel */}
        <div className="space-y-4 rounded-xl border border-zinc-800 bg-zinc-900/70 p-5 xl:col-span-4">
          <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
            <h2 className="flex items-center gap-2 text-base font-semibold text-white">
              <Ticket className="h-4 w-4 text-rose-400" />
              Counter Sale Cart
            </h2>
            {activeHold && (
              <Badge className="gap-1 border-amber-500/30 bg-amber-500/15 text-amber-200">
                <Clock className="h-3 w-3" />
                Hold {Math.floor(holdRemainingSeconds / 60)}:
                {String(holdRemainingSeconds % 60).padStart(2, '0')}
              </Badge>
            )}
          </div>

          {!activeHold ? (
            <div className="space-y-4">
              <div className="rounded-lg border border-zinc-800 bg-zinc-950/60 p-3 text-xs text-zinc-300">
                <p className="font-medium text-white">Selected Seats ({selectedSeatIds.length})</p>
                <p className="mt-1 text-zinc-400">
                  {selectedSeatIds.length === 0
                    ? 'Click available seats on the auditorium map to select them for counter hold.'
                    : selectedSeatIds
                        .map((id) => adapted?.seatById.get(id)?.seat.seatLabel ?? id)
                        .join(', ')}
                </p>
              </div>
              <Button
                type="button"
                className="w-full"
                onClick={handleHoldSelectedSeats}
                disabled={
                  !isOnline || !activeShift || selectedSeatIds.length === 0 || holdSeats.isPending
                }
              >
                {holdSeats.isPending ? 'Locking seats...' : 'Hold Selected Seats & Price'}
              </Button>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center justify-between rounded-lg border border-zinc-800 bg-zinc-950/60 p-3 text-xs">
                <div>
                  <p className="font-medium text-white">
                    Held Seats: {activeHold.seats.map((s) => s.seatLabel).join(', ')}
                  </p>
                  <p className="text-zinc-400">{activeHold.seats.length} ticket(s) locked</p>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="h-8 gap-1 text-rose-300 hover:bg-rose-950/40"
                  onClick={handleReleaseCurrentHold}
                  disabled={releaseHold.isPending}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Release
                </Button>
              </div>

              {/* Promo Code */}
              <div className="flex gap-2">
                <Input
                  value={promoCode}
                  onChange={(e) => setPromoCode(e.target.value)}
                  placeholder="Promo code (optional)"
                  className="h-9 bg-zinc-950 text-xs"
                />
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={handleApplyPromo}
                  disabled={quoteSale.isPending}
                >
                  Apply
                </Button>
              </div>

              {/* Price Summary */}
              {quote && (
                <div className="space-y-1.5 rounded-lg border border-zinc-800 bg-zinc-950/70 p-3 text-xs tabular-nums">
                  <div className="flex justify-between text-zinc-400">
                    <span>Seat Subtotal</span>
                    <span>
                      {currency} {quote.breakdown.seatSubtotal}
                    </span>
                  </div>
                  {Number(quote.breakdown.discountAmount) > 0 && (
                    <div className="flex justify-between text-emerald-300">
                      <span>Discount</span>
                      <span>
                        -{currency} {quote.breakdown.discountAmount}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between text-zinc-400">
                    <span>Service Fee</span>
                    <span>
                      {currency} {quote.breakdown.serviceFeeAmount}
                    </span>
                  </div>
                  <div className="flex justify-between text-zinc-400">
                    <span>Tax ({quote.breakdown.taxRatePercent}%)</span>
                    <span>
                      {currency} {quote.breakdown.taxAmount}
                    </span>
                  </div>
                  <div className="flex justify-between border-t border-zinc-800 pt-2 text-sm font-bold text-white">
                    <span>Total Due</span>
                    <span>
                      {currency} {quote.breakdown.totalAmount}
                    </span>
                  </div>
                </div>
              )}

              {/* Walk-in Guest Details */}
              <div className="grid gap-2.5 sm:grid-cols-2">
                <div>
                  <Label htmlFor="pos-guest-name" className="text-[11px] text-zinc-400">
                    Guest Name (optional)
                  </Label>
                  <Input
                    id="pos-guest-name"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Walk-in Guest"
                    className="mt-1 h-9 bg-zinc-950 text-xs"
                  />
                </div>
                <div>
                  <Label htmlFor="pos-guest-phone" className="text-[11px] text-zinc-400">
                    Phone (optional)
                  </Label>
                  <Input
                    id="pos-guest-phone"
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    placeholder="+1..."
                    className="mt-1 h-9 bg-zinc-950 text-xs"
                  />
                </div>
                <div className="sm:col-span-2">
                  <Label htmlFor="pos-guest-email" className="text-[11px] text-zinc-400">
                    Email (optional)
                  </Label>
                  <Input
                    id="pos-guest-email"
                    type="email"
                    value={customerEmail}
                    onChange={(e) => setCustomerEmail(e.target.value)}
                    placeholder="guest@example.com"
                    className="mt-1 h-9 bg-zinc-950 text-xs"
                  />
                </div>
                <div className="sm:col-span-2">
                  <Label htmlFor="pos-sale-notes" className="text-[11px] text-zinc-400">
                    Counter Notes (optional)
                  </Label>
                  <Input
                    id="pos-sale-notes"
                    value={posNotes}
                    onChange={(e) => setPosNotes(e.target.value)}
                    placeholder="Window sale note..."
                    className="mt-1 h-9 bg-zinc-950 text-xs"
                  />
                </div>
              </div>

              {/* Payment Method */}
              <div className="space-y-2">
                <Label className="text-xs text-zinc-300">Payment Method</Label>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      {
                        code: 'CASH',
                        label: 'Cash Drawer',
                        icon: <Banknote className="h-3.5 w-3.5" />,
                      },
                      {
                        code: 'CARD',
                        label: 'Card / Terminal',
                        icon: <CreditCard className="h-3.5 w-3.5" />,
                      },
                      {
                        code: 'BKASH',
                        label: 'bKash MFS',
                        icon: <CreditCard className="h-3.5 w-3.5" />,
                      },
                      {
                        code: 'NAGAD',
                        label: 'Nagad MFS',
                        icon: <CreditCard className="h-3.5 w-3.5" />,
                      },
                    ] as const
                  ).map((m) => (
                    <Button
                      key={m.code}
                      type="button"
                      size="sm"
                      variant={paymentMethod === m.code ? 'default' : 'outline'}
                      className="justify-start gap-1.5 text-xs"
                      onClick={() => setPaymentMethod(m.code)}
                    >
                      {m.icon}
                      {m.label}
                    </Button>
                  ))}
                </div>
              </div>

              {paymentMethod === 'CASH' && (
                <div className="space-y-2 rounded-lg border border-zinc-800 bg-zinc-950/70 p-3">
                  <Label htmlFor="pos-cash-tendered" className="text-xs text-zinc-300">
                    Cash Tendered ({currency})
                  </Label>
                  <Input
                    id="pos-cash-tendered"
                    value={amountTendered}
                    onChange={(e) => setAmountTendered(e.target.value)}
                    placeholder={totalDueDecimal}
                    className="h-9 bg-zinc-900 font-mono text-sm"
                  />
                  <div className="flex flex-wrap gap-1.5">
                    {quickCashOptions.map((val) => (
                      <Button
                        key={val}
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-7 px-2 text-[11px]"
                        onClick={() => setAmountTendered(val)}
                      >
                        {currency} {val}
                      </Button>
                    ))}
                  </div>
                  {cashPreview && (
                    <div className="flex justify-between pt-1 text-xs font-semibold tabular-nums">
                      <span className="text-zinc-400">Change Due:</span>
                      <span
                        className={cashPreview.isSufficient ? 'text-emerald-300' : 'text-rose-300'}
                      >
                        {cashPreview.isSufficient
                          ? `${currency} ${cashPreview.changeDecimal}`
                          : 'Insufficient cash tendered'}
                      </span>
                    </div>
                  )}
                </div>
              )}

              <Button
                type="button"
                className="w-full"
                onClick={handleCompleteSale}
                disabled={
                  !isOnline ||
                  !activeShift ||
                  !quote ||
                  createSale.isPending ||
                  (paymentMethod === 'CASH' && !cashPreview?.isSufficient)
                }
              >
                {createSale.isPending
                  ? 'Processing Counter Sale...'
                  : paymentMethod === 'CASH'
                    ? `Collect ${currency} ${totalDueDecimal} & Confirm Sale`
                    : `Create Counter Sale (${paymentMethod})`}
              </Button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
