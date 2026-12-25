'use client';

import {
  formatMoney,
  parseDecimalToMinorUnits,
  type PaymentMethodValue,
  type PosCreateSaleResponseDto,
  type PosSaleQuoteResponseDto,
  type SeatHoldGroupDto,
  subtractMinorUnits,
  toWholeTakaNumber,
} from '@scenovix/shared';
import {
  AlertCircle,
  Banknote,
  CheckCircle2,
  Clock,
  Compass,
  CreditCard,
  Eye,
  Film,
  Monitor,
  Printer,
  RefreshCw,
  Tag,
  Ticket,
  Trash2,
  Zap,
} from 'lucide-react';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';

import { PosReceiptView } from '@/components/pos/pos-receipt-view';
import { findBestAvailableSeatBlock } from '@/components/seat-map/best-seat-finder';
import { SeatLegend } from '@/components/seat-map/seat-legend';
import { SeatMap } from '@/components/seat-map/seat-map';
import {
  buildSeatLookupAndOrderedIds,
  isSeatSelectableByCustomer,
  resolveCustomerSeatVisualState,
} from '@/components/seat-map/seat-map-adapter';
import { SeatViewingPerspective } from '@/components/seat-map/seat-viewing-perspective';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useNetworkStatus } from '@/hooks/use-network-status';
import {
  usePosActiveShift,
  usePosMutations,
  usePosReceipt,
  usePosShowtimes,
  usePosShowtimeSeatMap,
  usePosTerminals,
} from '@/hooks/use-pos';
import { useSeatMapRealtime } from '@/hooks/use-seat-map-realtime';
import { useAuth } from '@/providers/auth-provider';

export function PosSeatMapSale({ initialShowtimeId }: { initialShowtimeId?: string }) {
  const { accessToken } = useAuth();
  const { isOnline } = useNetworkStatus();
  const activeShiftQuery = usePosActiveShift();
  const terminalsQuery = usePosTerminals();
  const showtimesQuery = usePosShowtimes();
  const { openShift, holdSeats, releaseHold, quoteSale, createSale, verifySalePayment } =
    usePosMutations();

  const [selectedShowtimeId, setSelectedShowtimeId] = useState<string>(initialShowtimeId ?? '');
  const [selectedSeatIds, setSelectedSeatIds] = useState<string[]>([]);
  const [inspectedSeatId, setInspectedSeatId] = useState<string | null>(null);
  const [show3DPreview, setShow3DPreview] = useState(false);

  const [activeHold, setActiveHold] = useState<SeatHoldGroupDto | null>(null);
  const [quote, setQuote] = useState<PosSaleQuoteResponseDto | null>(null);
  const [showOptionalDetails, setShowOptionalDetails] = useState(false);
  const [promoCode, setPromoCode] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethodValue>('CASH');
  const [amountTendered, setAmountTendered] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [posNotes, setPosNotes] = useState('');

  // Inline quick shift opening state (zero navigation away)
  const [quickTerminalId, setQuickTerminalId] = useState('');
  const [quickOpeningCash, setQuickOpeningCash] = useState('5000');

  const [completedSale, setCompletedSale] = useState<PosCreateSaleResponseDto | null>(null);
  const [receiptModalOpen, setReceiptModalOpen] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [isExpressSubmitting, setIsExpressSubmitting] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const showtimesList = showtimesQuery.data?.showtimes ?? [];
  const effectiveShowtimeId = selectedShowtimeId || showtimesList[0]?.id || '';
  const seatMapQuery = usePosShowtimeSeatMap(effectiveShowtimeId || null);

  const receiptQuery = usePosReceipt(
    receiptModalOpen && completedSale ? completedSale.sale.id : null,
  );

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

  const inspectedSeatGeometry = useMemo(() => {
    if (!adapted || !inspectedSeatId) return null;
    return adapted.seatById.get(inspectedSeatId)?.geometry ?? null;
  }, [adapted, inspectedSeatId]);

  const activeShift = activeShiftQuery.data?.shift ?? null;
  const availableTerminals = (terminalsQuery.data?.terminals ?? []).filter(
    (t) => t.isActive && (!t.activeShift || t.allowConcurrentShifts),
  );
  const effectiveQuickTerminalId = quickTerminalId || availableTerminals[0]?.id || '';

  const currency = quote?.breakdown.currency ?? showtimesQuery.data?.branchCurrency ?? 'BDT';

  // Instant zero-latency client-side estimate while clicking seats
  const selectedSeatObjects = useMemo(() => {
    if (!adapted) return [];
    return selectedSeatIds
      .map((id) => adapted.seatById.get(id)?.seat)
      .filter((s): s is NonNullable<typeof s> => Boolean(s));
  }, [adapted, selectedSeatIds]);

  const instantEstimatedTotalTaka = useMemo(() => {
    if (quote) {
      return toWholeTakaNumber(quote.breakdown.totalAmount);
    }
    const subtotalMinor = selectedSeatObjects.reduce(
      (sum, seat) => sum + parseDecimalToMinorUnits(seat.price),
      0n,
    );
    return toWholeTakaNumber(subtotalMinor);
  }, [quote, selectedSeatObjects]);

  const totalDueString = quote?.breakdown.totalAmount ?? `${instantEstimatedTotalTaka}.00`;

  const cashPreview = useMemo(() => {
    if (paymentMethod !== 'CASH') {
      return null;
    }
    if (!activeHold && selectedSeatIds.length === 0) {
      return null;
    }
    try {
      const dueMinor = parseDecimalToMinorUnits(totalDueString);
      if (!amountTendered.trim()) {
        return { isSufficient: true, changeTaka: 0 };
      }
      const tenderedMinor = parseDecimalToMinorUnits(amountTendered);
      if (tenderedMinor < dueMinor) {
        return { isSufficient: false, changeTaka: 0 };
      }
      return {
        isSufficient: true,
        changeTaka: toWholeTakaNumber(subtractMinorUnits(tenderedMinor, dueMinor)),
      };
    } catch {
      return { isSufficient: false, changeTaka: 0 };
    }
  }, [activeHold, amountTendered, paymentMethod, selectedSeatIds.length, totalDueString]);

  const quickCashOptions = useMemo(() => {
    const base = instantEstimatedTotalTaka;
    if (base <= 0) return [];
    return Array.from(new Set([base, 500, 1000, 2000, 5000].filter((v) => v >= base)));
  }, [instantEstimatedTotalTaka]);

  const handleShowtimeChange = (nextId: string) => {
    setSelectedShowtimeId(nextId);
    setSelectedSeatIds([]);
    setInspectedSeatId(null);
    setActiveHold(null);
    setQuote(null);
    setCompletedSale(null);
    setAmountTendered('');
    setActionError(null);
  };

  const handleToggleSeat = (seatId: string) => {
    if (!adapted) return;
    const entry = adapted.seatById.get(seatId);
    if (!entry) return;
    setInspectedSeatId(seatId);
    const state = seatStateById.get(seatId);
    if (!state || !isSeatSelectableByCustomer(state)) return;

    setCompletedSale(null);
    setActionError(null);
    setSelectedSeatIds((prev) =>
      prev.includes(seatId) ? prev.filter((id) => id !== seatId) : [...prev, seatId],
    );
  };

  const handleQuickOpenShift = async () => {
    if (!effectiveQuickTerminalId) return;
    setActionError(null);
    try {
      await openShift.mutateAsync({
        terminalId: effectiveQuickTerminalId,
        openingCashBalance: String(toWholeTakaNumber(quickOpeningCash)),
      });
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to start shift.');
    }
  };

  const runQuoteForHold = async (hold: SeatHoldGroupDto, nextPromo?: string) => {
    const quoted = await quoteSale.mutateAsync({
      holdGroupId: hold.holdGroupId,
      showtimeId: hold.showtimeId,
      ...(nextPromo?.trim() ? { promoCode: nextPromo.trim().toUpperCase() } : {}),
    });
    setQuote(quoted);
    return quoted;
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

  /**
   * 1-Click Express Counter Checkout:
   * Automatically holds selected seats (if not already held) -> completes POS sale -> opens printable ticket!
   */
  const handleExpressSell = async () => {
    if (!activeShift || !isOnline || !effectiveShowtimeId) return;
    if (!activeHold && selectedSeatIds.length === 0) return;

    setActionError(null);
    setIsExpressSubmitting(true);
    try {
      let holdToConvert = activeHold;
      let resolvedTotal = totalDueString;

      if (!holdToConvert) {
        holdToConvert = await holdSeats.mutateAsync({
          showtimeId: effectiveShowtimeId,
          seatIds: selectedSeatIds,
          idempotencyKey: crypto.randomUUID(),
        });
        resolvedTotal = holdToConvert.totalAmount;
      }

      const effectiveTendered =
        paymentMethod === 'CASH'
          ? amountTendered.trim() || String(toWholeTakaNumber(resolvedTotal))
          : undefined;

      const created = await createSale.mutateAsync({
        idempotencyKey: crypto.randomUUID(),
        input: {
          holdGroupId: holdToConvert.holdGroupId,
          showtimeId: holdToConvert.showtimeId,
          terminalId: activeShift.terminalId,
          paymentMethod,
          ...(effectiveTendered ? { amountTendered: effectiveTendered } : {}),
          ...(promoCode.trim() ? { promoCode: promoCode.trim().toUpperCase() } : {}),
          ...(customerName.trim() ? { customerName: customerName.trim() } : {}),
          ...(customerPhone.trim() ? { customerPhone: customerPhone.trim() } : {}),
          ...(customerEmail.trim() ? { customerEmail: customerEmail.trim() } : {}),
          ...(posNotes.trim() ? { posNotes: posNotes.trim() } : {}),
          customerOrigin: typeof window !== 'undefined' ? window.location.origin : undefined,
        },
      });

      setCompletedSale(created);
      setReceiptModalOpen(true);
      setActiveHold(null);
      setQuote(null);
      setSelectedSeatIds([]);
      setAmountTendered('');
      setPromoCode('');
      await seatMapQuery.refetch();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to complete ticket sale.');
    } finally {
      setIsExpressSubmitting(false);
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

  const resetForNextCustomer = () => {
    setCompletedSale(null);
    setReceiptModalOpen(false);
    setSelectedSeatIds([]);
    setAmountTendered('');
    setCustomerName('');
    setCustomerPhone('');
    setCustomerEmail('');
    setPosNotes('');
    setPromoCode('');
    setActionError(null);
  };

  const activeSeatCount = activeHold ? activeHold.seats.length : selectedSeatIds.length;
  const activeSeatLabels = activeHold
    ? activeHold.seats.map((s) => s.seatLabel)
    : selectedSeatObjects.map((s) => s.seatLabel);

  return (
    <div className="space-y-4">
      {/* Inline 1-Click Shift Starter (no separate page needed) */}
      {!activeShift && !activeShiftQuery.isLoading && (
        <div className="no-print flex flex-wrap items-center justify-between gap-4 rounded-xl border border-amber-500/40 bg-amber-500/10 px-5 py-4">
          <div className="flex items-start gap-3">
            <AlertCircle className="mt-0.5 h-5 w-5 text-amber-300" />
            <div>
              <p className="text-sm font-semibold text-amber-100">
                Start Counter Shift to Issue Tickets
              </p>
              <p className="text-xs text-amber-200/80">
                Pick a counter terminal & starting drawer balance right here to sell immediately.
              </p>
            </div>
          </div>
          {availableTerminals.length > 0 ? (
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Select counter terminal"
                value={effectiveQuickTerminalId}
                onChange={(e) => setQuickTerminalId(e.target.value)}
                className="h-9 rounded-md border border-zinc-700 bg-zinc-950 px-2.5 text-xs text-white"
              >
                {availableTerminals.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.terminalCode} — {t.name}
                  </option>
                ))}
              </select>
              <Input
                value={quickOpeningCash}
                onChange={(e) => setQuickOpeningCash(e.target.value.replace(/[^0-9]/g, ''))}
                placeholder="Opening float ৳"
                className="h-9 w-28 bg-zinc-950 font-mono text-xs"
              />
              <Button
                type="button"
                size="sm"
                onClick={handleQuickOpenShift}
                disabled={openShift.isPending || !effectiveQuickTerminalId}
              >
                {openShift.isPending ? 'Starting...' : 'Start Shift & Sell'}
              </Button>
            </div>
          ) : (
            <Button asChild size="sm">
              <Link href="/pos/shifts/open">Open Shift</Link>
            </Button>
          )}
        </div>
      )}

      {/* Fast Showtime Quick-Switch Pill Bar */}
      <div className="no-print rounded-xl border border-zinc-800 bg-zinc-900/60 p-3.5">
        <div className="mb-2 flex items-center justify-between gap-2">
          <p className="flex items-center gap-1.5 text-xs font-semibold text-zinc-300">
            <Film className="h-3.5 w-3.5 text-rose-400" />
            1. Pick Movie &amp; Showtime
          </p>
          <div className="flex items-center gap-2">
            <Badge className="border-zinc-700 bg-zinc-950 text-[11px] text-zinc-300">
              Live Sync: {seatSocketStatus}
            </Badge>
            <Button
              type="button"
              variant="outline"
              size="xs"
              onClick={() => seatMapQuery.refetch()}
              disabled={seatMapQuery.isFetching}
              className="gap-1"
            >
              <RefreshCw className="h-3 w-3" />
              Refresh
            </Button>
          </div>
        </div>

        {showtimesList.length === 0 ? (
          <p className="text-xs text-zinc-400">
            No active showtimes published for this branch yet.
          </p>
        ) : (
          <div className="flex gap-2 overflow-x-auto pb-1">
            {showtimesList.map((st) => {
              const selected = st.id === effectiveShowtimeId;
              const startLabel = new Date(st.startTime).toLocaleTimeString([], {
                hour: '2-digit',
                minute: '2-digit',
              });
              return (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => handleShowtimeChange(st.id)}
                  className={`shrink-0 rounded-lg border px-3 py-2 text-left transition-all ${
                    selected
                      ? 'border-rose-500 bg-rose-600/20 text-white shadow-sm'
                      : 'border-zinc-800 bg-zinc-950/70 text-zinc-300 hover:border-zinc-700 hover:bg-zinc-900'
                  }`}
                >
                  <p className="text-xs font-semibold">{st.movieTitle}</p>
                  <p className="mt-0.5 text-[11px] text-zinc-400">
                    {st.screenName} · {startLabel} ·{' '}
                    <span className="font-medium text-emerald-300">
                      {st.availableSeatCount} free
                    </span>
                  </p>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {actionError && (
        <div
          role="alert"
          className="no-print rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-200"
        >
          {actionError}
        </div>
      )}

      {completedSale && (
        <div className="no-print rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 text-emerald-200">
              <CheckCircle2 className="h-5 w-5 shrink-0" />
              <div>
                <h2 className="text-sm font-bold">
                  {completedSale.paymentActionRequired
                    ? `Pending POS Booking ${completedSale.sale.bookingReference}`
                    : `Ticket Confirmed — ${completedSale.sale.bookingReference}`}
                </h2>
                <p className="text-xs text-emerald-100/80">
                  Seats: {completedSale.sale.seatLabels.join(', ')} · Total:{' '}
                  {formatMoney(completedSale.sale.totalAmount, completedSale.sale.currency)}
                  {completedSale.changeGiven
                    ? ` · Paid: ${formatMoney(completedSale.amountTendered)} · Change: ${formatMoney(completedSale.changeGiven)}`
                    : ''}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {completedSale.paymentActionRequired && (
                <Button
                  type="button"
                  size="sm"
                  onClick={handleVerifyExternalSandbox}
                  disabled={verifySalePayment.isPending}
                >
                  {verifySalePayment.isPending ? 'Verifying...' : 'Confirm Gateway Payment'}
                </Button>
              )}
              <Button
                type="button"
                size="sm"
                className="gap-1.5"
                onClick={() => setReceiptModalOpen(true)}
              >
                <Printer className="h-4 w-4" />
                Print Ticket / Receipt
              </Button>
              <Button type="button" size="sm" variant="outline" onClick={resetForNextCustomer}>
                Next Customer
              </Button>
            </div>
          </div>
        </div>
      )}

      <div className="no-print grid gap-5 xl:grid-cols-12">
        {/* Left: Instant Interactive Seat Map + Optional 3D Seat POV */}
        <div className="space-y-3 rounded-xl border border-zinc-800 bg-zinc-900/50 p-4 xl:col-span-8">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <SeatLegend categories={seatMapQuery.data?.categories ?? []} />
            <div className="flex flex-wrap items-center gap-1.5">
              {seatMapQuery.data && !activeHold && (
                <div className="flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-950/70 px-2 py-1">
                  <Compass className="h-3 w-3 text-rose-400" aria-hidden="true" />
                  <span className="text-[11px] text-zinc-400">Best:</span>
                  {[1, 2, 3, 4].map((cnt) => (
                    <button
                      key={cnt}
                      type="button"
                      onClick={() => {
                        if (!seatMapQuery.data) return;
                        const match = findBestAvailableSeatBlock(seatMapQuery.data, cnt);
                        if (!match) {
                          setActionError(`No ${cnt} adjacent available seats found.`);
                          return;
                        }
                        setActionError(null);
                        setSelectedSeatIds(match.seatIds);
                        setInspectedSeatId(
                          match.seatIds[Math.floor(match.seatIds.length / 2)] ?? null,
                        );
                      }}
                      className="rounded border border-zinc-700 bg-zinc-900 px-1.5 py-0.5 text-[11px] font-medium text-zinc-200 hover:border-rose-500/60 hover:text-white"
                    >
                      {cnt}
                    </button>
                  ))}
                </div>
              )}
              <Button
                type="button"
                size="xs"
                variant="outline"
                onClick={() => setShow3DPreview((prev) => !prev)}
                className="gap-1.5"
              >
                <Eye className="h-3.5 w-3.5" />
                {show3DPreview ? 'Hide 3D Seat View' : 'Show 3D Seat View'}
              </Button>
            </div>
          </div>

          {show3DPreview && adapted && seatMapQuery.data && (
            <SeatViewingPerspective
              seat={inspectedSeatGeometry}
              screen={adapted.screenGeometry}
              sections={seatMapQuery.data.sections}
              selectedSeatIds={selectedSet}
              movieTitle={seatMapQuery.data.showtime.movieTitle}
              movieBannerUrl={
                seatMapQuery.data.showtime.movieBannerUrl ??
                seatMapQuery.data.showtime.moviePosterUrl
              }
              onSelectSeatFrom3D={(seatId) => {
                setInspectedSeatId(seatId);
                handleToggleSeat(seatId);
              }}
              stageHeightClass="h-64 sm:h-80"
              defaultViewMode="pov"
            />
          )}

          {seatMapQuery.isLoading ? (
            <div className="flex h-80 items-center justify-center text-sm text-zinc-400">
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
              Select a showtime above to display seats.
            </div>
          )}
        </div>

        {/* Right: Single-Step Instant Counter Checkout */}
        <div className="space-y-4 rounded-xl border border-zinc-800 bg-zinc-900/75 p-5 xl:col-span-4">
          <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
            <h2 className="flex items-center gap-2 text-base font-bold text-white">
              <Zap className="h-4 w-4 text-rose-400" />
              Express Counter Checkout
            </h2>
            {activeHold && (
              <Badge className="gap-1 border-amber-500/30 bg-amber-500/15 text-amber-200">
                <Clock className="h-3 w-3" />
                {Math.floor(holdRemainingSeconds / 60)}:
                {String(holdRemainingSeconds % 60).padStart(2, '0')}
              </Badge>
            )}
          </div>

          {/* Selected Seats & Instant Whole-Taka Total */}
          <div className="rounded-lg border border-zinc-800 bg-zinc-950/70 p-3.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-zinc-400">
                Selected Seats ({activeSeatCount})
              </span>
              {activeHold ? (
                <button
                  type="button"
                  onClick={handleReleaseCurrentHold}
                  disabled={releaseHold.isPending}
                  className="inline-flex items-center gap-1 text-[11px] text-rose-300 hover:underline"
                >
                  <Trash2 className="h-3 w-3" />
                  Release Hold
                </button>
              ) : selectedSeatIds.length > 0 ? (
                <button
                  type="button"
                  onClick={() => setSelectedSeatIds([])}
                  className="text-[11px] text-zinc-400 hover:text-white"
                >
                  Clear
                </button>
              ) : null}
            </div>
            <p className="mt-1 font-mono text-sm font-semibold text-white">
              {activeSeatLabels.length === 0 ? 'Tap seats on the map' : activeSeatLabels.join(', ')}
            </p>
            <div className="mt-3 flex items-baseline justify-between border-t border-zinc-800 pt-2.5">
              <span className="text-xs text-zinc-400">Total Payable</span>
              <span className="text-xl font-bold text-emerald-300 tabular-nums">
                {formatMoney(instantEstimatedTotalTaka, currency)}
              </span>
            </div>
          </div>

          {/* Payment Method Pills */}
          <div className="space-y-2">
            <Label className="text-xs text-zinc-300">Payment Method</Label>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  { code: 'CASH', label: 'Cash', icon: <Banknote className="h-3.5 w-3.5" /> },
                  { code: 'CARD', label: 'Card', icon: <CreditCard className="h-3.5 w-3.5" /> },
                  { code: 'BKASH', label: 'bKash', icon: <CreditCard className="h-3.5 w-3.5" /> },
                  { code: 'NAGAD', label: 'Nagad', icon: <CreditCard className="h-3.5 w-3.5" /> },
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

          {/* Cash Tendered + Whole Taka Quick Denomination Buttons */}
          {paymentMethod === 'CASH' && activeSeatCount > 0 && (
            <div className="space-y-2 rounded-lg border border-zinc-800 bg-zinc-950/70 p-3">
              <div className="flex items-center justify-between">
                <Label htmlFor="pos-cash-tendered" className="text-xs text-zinc-300">
                  Cash Received (৳)
                </Label>
                <span className="text-[11px] text-zinc-400">Leave blank for exact</span>
              </div>
              <Input
                id="pos-cash-tendered"
                value={amountTendered}
                onChange={(e) => setAmountTendered(e.target.value.replace(/[^0-9]/g, ''))}
                placeholder={String(instantEstimatedTotalTaka)}
                className="h-9 bg-zinc-900 font-mono text-sm"
              />
              {quickCashOptions.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {quickCashOptions.map((val) => (
                    <Button
                      key={val}
                      type="button"
                      size="xs"
                      variant={Number(amountTendered) === val ? 'default' : 'outline'}
                      onClick={() => setAmountTendered(String(val))}
                    >
                      {val === instantEstimatedTotalTaka ? `Exact ৳${val}` : formatMoney(val)}
                    </Button>
                  ))}
                </div>
              )}
              {cashPreview && (
                <div className="flex justify-between pt-1 text-xs font-semibold tabular-nums">
                  <span className="text-zinc-400">Change Return:</span>
                  <span className={cashPreview.isSufficient ? 'text-emerald-300' : 'text-rose-300'}>
                    {cashPreview.isSufficient
                      ? formatMoney(cashPreview.changeTaka)
                      : 'Insufficient cash received'}
                  </span>
                </div>
              )}
            </div>
          )}

          {/* Primary 1-Click Action */}
          <Button
            type="button"
            className="h-11 w-full gap-2 text-sm font-bold"
            onClick={handleExpressSell}
            disabled={
              !isOnline ||
              !activeShift ||
              activeSeatCount === 0 ||
              isExpressSubmitting ||
              createSale.isPending ||
              holdSeats.isPending ||
              (paymentMethod === 'CASH' && cashPreview !== null && !cashPreview.isSufficient)
            }
          >
            <Ticket className="h-4 w-4" />
            {isExpressSubmitting || createSale.isPending
              ? 'Issuing Ticket...'
              : paymentMethod === 'CASH'
                ? `Issue & Print Ticket (${formatMoney(instantEstimatedTotalTaka)})`
                : `Confirm ${paymentMethod} Sale (${formatMoney(instantEstimatedTotalTaka)})`}
          </Button>

          {/* Optional Promo / Guest Info Drawer */}
          <div className="border-t border-zinc-800 pt-2">
            <button
              type="button"
              onClick={() => setShowOptionalDetails((prev) => !prev)}
              className="flex w-full items-center justify-between py-1 text-xs text-zinc-400 hover:text-zinc-200"
            >
              <span className="flex items-center gap-1.5">
                <Tag className="h-3.5 w-3.5" />
                Promo Code / Walk-in Guest Details
              </span>
              <span>{showOptionalDetails ? 'Hide' : 'Optional'}</span>
            </button>

            {showOptionalDetails && (
              <div className="mt-3 space-y-3">
                {!activeHold ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="w-full text-xs"
                    onClick={handleHoldSelectedSeats}
                    disabled={
                      !isOnline ||
                      !activeShift ||
                      selectedSeatIds.length === 0 ||
                      holdSeats.isPending
                    }
                  >
                    <Monitor className="mr-1.5 h-3.5 w-3.5" />
                    {holdSeats.isPending
                      ? 'Locking Seats...'
                      : 'Lock Seats First (for Promo Quote)'}
                  </Button>
                ) : (
                  <div className="flex gap-2">
                    <Input
                      value={promoCode}
                      onChange={(e) => setPromoCode(e.target.value)}
                      placeholder="Promo code"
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
                )}

                <div className="grid gap-2 sm:grid-cols-2">
                  <Input
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Guest name"
                    className="h-9 bg-zinc-950 text-xs"
                  />
                  <Input
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    placeholder="Phone (+880...)"
                    className="h-9 bg-zinc-950 text-xs"
                  />
                  <Input
                    type="email"
                    value={customerEmail}
                    onChange={(e) => setCustomerEmail(e.target.value)}
                    placeholder="Email (optional)"
                    className="h-9 bg-zinc-950 text-xs sm:col-span-2"
                  />
                  <Input
                    value={posNotes}
                    onChange={(e) => setPosNotes(e.target.value)}
                    placeholder="Counter note"
                    className="h-9 bg-zinc-950 text-xs sm:col-span-2"
                  />
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Instant Inline Printable Receipt & Ticket Modal */}
      <Dialog open={receiptModalOpen} onOpenChange={setReceiptModalOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader className="no-print">
            <DialogTitle>Ticket Issued &amp; Receipt Ready</DialogTitle>
            <DialogDescription>
              Print directly for the customer or click Next Customer to clear the counter cart.
            </DialogDescription>
          </DialogHeader>
          {receiptQuery.isLoading ? (
            <div className="py-10 text-center text-sm text-zinc-400">
              Loading printable receipt &amp; QR tickets...
            </div>
          ) : receiptQuery.data ? (
            <div className="space-y-4">
              <PosReceiptView receipt={receiptQuery.data} />
              <div className="no-print flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={resetForNextCustomer}>
                  Next Customer
                </Button>
              </div>
            </div>
          ) : (
            <div className="py-6 text-center text-sm text-zinc-400">
              Sale confirmed ({completedSale?.sale.bookingReference}).{' '}
              <Button type="button" variant="outline" size="sm" onClick={resetForNextCustomer}>
                Done
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
