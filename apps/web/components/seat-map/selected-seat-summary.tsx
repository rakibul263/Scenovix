'use client';

import {
  type BookingPriceBreakdownDto,
  formatMoney,
  type SeatHoldGroupDto,
  type ShowtimeInventorySeatDto,
} from '@scenovix/shared';
import { Lock, Tag, Ticket, X } from 'lucide-react';
import { useState } from 'react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';

import { SeatHoldCountdown } from './seat-hold-countdown';
import { SeatSelectionActions } from './seat-selection-actions';

export function SelectedSeatSummary({
  selectedSeats,
  activeHold,
  maxSeatsPerBooking,
  holdDurationSeconds,
  maxHoldExtensions,
  serverTimeOffsetMs,
  isHoldExpired,
  isCreatingHold,
  isExtendingHold,
  isReleasingHold,
  isCreatingBooking = false,
  isApplyingPromo = false,
  promoBreakdown = null,
  promoError = null,
  onApplyPromoCode,
  onClearPromoCode,
  onRemoveLocalSeat,
  onClearLocalSelection,
  onCreateHold,
  onExtendHold,
  onReleaseHold,
  onHoldExpired,
  onContinueToCheckoutPreview,
}: {
  selectedSeats: ShowtimeInventorySeatDto[];
  activeHold: SeatHoldGroupDto | null;
  maxSeatsPerBooking: number;
  holdDurationSeconds: number;
  maxHoldExtensions: number;
  serverTimeOffsetMs: number;
  isHoldExpired: boolean;
  isCreatingHold: boolean;
  isExtendingHold: boolean;
  isReleasingHold: boolean;
  isCreatingBooking?: boolean;
  isApplyingPromo?: boolean;
  promoBreakdown?: BookingPriceBreakdownDto | null;
  promoError?: string | null;
  onApplyPromoCode?: (code: string) => void;
  onClearPromoCode?: () => void;
  onRemoveLocalSeat: (seatId: string) => void;
  onClearLocalSelection: () => void;
  onCreateHold: () => void;
  onExtendHold: () => void;
  onReleaseHold: () => void;
  onHoldExpired: () => void;
  onContinueToCheckoutPreview: (promoCode?: string) => void;
}) {
  const [promoInput, setPromoInput] = useState('');
  const hasActiveUnexpiredHold = Boolean(activeHold && !isHoldExpired);

  const estimatedCents = selectedSeats.reduce(
    (sum, s) => sum + Math.round(Number(s.price || 0) * 100),
    0,
  );
  const estimatedCurrency = selectedSeats[0]?.currency ?? 'BDT';

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between gap-2">
          <CardTitle className="flex items-center gap-2 text-sm">
            {hasActiveUnexpiredHold ? (
              <Lock className="h-4 w-4 text-emerald-400" aria-hidden="true" />
            ) : (
              <Ticket className="text-primary h-4 w-4" aria-hidden="true" />
            )}
            <span>{hasActiveUnexpiredHold ? 'Temporary Seat Hold' : 'Selected Seats'}</span>
          </CardTitle>
          <Badge variant="outline" className="font-mono text-[11px]">
            {hasActiveUnexpiredHold
              ? `${activeHold!.seats.length} held`
              : `${selectedSeats.length} / ${maxSeatsPerBooking}`}
          </Badge>
        </div>
        <CardDescription className="text-xs">
          {hasActiveUnexpiredHold
            ? 'Backed by centralized inventory until your countdown expires.'
            : `Choose up to ${maxSeatsPerBooking} available seats before placing a temporary hold.`}
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-4">
        {activeHold ? (
          <SeatHoldCountdown
            expiresAt={activeHold.expiresAt}
            serverTimeOffsetMs={serverTimeOffsetMs}
            totalDurationSeconds={holdDurationSeconds}
            onExpired={onHoldExpired}
          />
        ) : null}

        {hasActiveUnexpiredHold ? (
          <div className="space-y-2">
            {activeHold!.seats.map((item) => (
              <div
                key={item.id}
                className="border-border/80 bg-background/50 flex items-center justify-between rounded-lg border px-3 py-2 text-xs"
              >
                <div>
                  <span className="font-mono font-bold">{item.seatLabel}</span>
                  <span className="text-muted-foreground"> · {item.categoryName}</span>
                </div>
                <span className="font-mono font-medium">
                  {formatMoney(item.price, item.currency)}
                </span>
              </div>
            ))}

            <div className="border-border/70 flex items-center justify-between border-t pt-3 text-sm">
              <span className="font-medium">Hold Subtotal</span>
              <span className="font-mono font-bold">
                {formatMoney(activeHold!.totalAmount, activeHold!.currency)}
              </span>
            </div>

            {onApplyPromoCode ? (
              <div className="border-border/70 space-y-2 border-t pt-3">
                <label
                  htmlFor="seat-hold-promo-input"
                  className="text-muted-foreground flex items-center gap-1.5 text-[11px] font-medium"
                >
                  <Tag className="h-3 w-3" aria-hidden="true" />
                  <span>Promo Code (Optional)</span>
                </label>
                <div className="flex gap-2">
                  <Input
                    id="seat-hold-promo-input"
                    value={promoInput}
                    onChange={(e) => setPromoInput(e.target.value.toUpperCase())}
                    placeholder="e.g. WELCOME10"
                    className="h-8 font-mono text-xs uppercase"
                    maxLength={64}
                  />
                  {promoBreakdown?.appliedDiscount ? (
                    <Button
                      type="button"
                      size="xs"
                      variant="outline"
                      onClick={() => {
                        setPromoInput('');
                        onClearPromoCode?.();
                      }}
                    >
                      Remove
                    </Button>
                  ) : (
                    <Button
                      type="button"
                      size="xs"
                      variant="outline"
                      disabled={!promoInput.trim() || isApplyingPromo}
                      onClick={() => onApplyPromoCode(promoInput.trim())}
                    >
                      {isApplyingPromo ? 'Checking...' : 'Apply'}
                    </Button>
                  )}
                </div>
                {promoError ? (
                  <p role="alert" className="text-destructive text-[11px]">
                    {promoError}
                  </p>
                ) : null}
                {promoBreakdown?.appliedDiscount ? (
                  <div className="rounded-lg border border-emerald-500/35 bg-emerald-950/30 p-2.5 text-[11px] text-emerald-100">
                    <div className="flex justify-between">
                      <span>Discount ({promoBreakdown.appliedDiscount.code})</span>
                      <span className="font-mono">
                        -{formatMoney(promoBreakdown.discountAmount, promoBreakdown.currency)}
                      </span>
                    </div>
                    <div className="mt-1 flex justify-between font-semibold">
                      <span>Estimated Payable Total</span>
                      <span className="font-mono">
                        {formatMoney(promoBreakdown.totalAmount, promoBreakdown.currency)}
                      </span>
                    </div>
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>
        ) : selectedSeats.length === 0 ? (
          <div className="border-border/70 text-muted-foreground rounded-lg border border-dashed py-6 text-center text-xs">
            Tap or click available seats on the map to begin.
          </div>
        ) : (
          <div className="space-y-2">
            <div className="flex items-center justify-end">
              <button
                type="button"
                onClick={onClearLocalSelection}
                className="text-muted-foreground hover:text-foreground text-[11px] underline-offset-4 hover:underline"
              >
                Clear selection
              </button>
            </div>
            {selectedSeats.map((seat) => (
              <div
                key={seat.seatId}
                className="border-border/80 bg-background/50 flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs"
              >
                <div className="min-w-0">
                  <span className="font-mono font-bold">{seat.seatLabel}</span>
                  <span className="text-muted-foreground"> · {seat.categoryName}</span>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <span className="font-mono font-medium">
                    {formatMoney(seat.price, seat.currency)}
                  </span>
                  <button
                    type="button"
                    aria-label={`Remove seat ${seat.seatLabel}`}
                    onClick={() => onRemoveLocalSeat(seat.seatId)}
                    className="text-muted-foreground hover:text-foreground rounded p-0.5"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            ))}

            <div className="border-border/70 space-y-1 border-t pt-3">
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">Estimated Subtotal</span>
                <span className="font-mono font-bold">
                  {formatMoney(estimatedCents / 100, estimatedCurrency)}
                </span>
              </div>
              <p className="text-muted-foreground text-[11px]">
                Final hold total is confirmed server-side when seats are temporarily reserved.
              </p>
            </div>
          </div>
        )}

        <SeatSelectionActions
          activeHold={activeHold}
          selectedCount={selectedSeats.length}
          maxHoldExtensions={maxHoldExtensions}
          isHoldExpired={isHoldExpired}
          isCreatingHold={isCreatingHold}
          isExtendingHold={isExtendingHold}
          isReleasingHold={isReleasingHold}
          isCreatingBooking={isCreatingBooking}
          onCreateHold={onCreateHold}
          onExtendHold={onExtendHold}
          onReleaseHold={onReleaseHold}
          onContinueToCheckoutPreview={() =>
            onContinueToCheckoutPreview(
              promoBreakdown?.appliedDiscount?.code ?? (promoInput.trim() || undefined),
            )
          }
        />
      </CardContent>
    </Card>
  );
}
