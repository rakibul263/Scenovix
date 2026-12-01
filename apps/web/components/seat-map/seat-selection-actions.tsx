'use client';

import type { SeatHoldGroupDto } from '@scenovix/shared';
import { ArrowRight, Clock, Loader2, Trash2 } from 'lucide-react';
import { useState } from 'react';

import { Button } from '@/components/ui/button';

export function SeatSelectionActions({
  activeHold,
  selectedCount,
  maxHoldExtensions = 2,
  isHoldExpired,
  isCreatingHold,
  isExtendingHold,
  isReleasingHold,
  isCreatingBooking = false,
  onCreateHold,
  onExtendHold,
  onReleaseHold,
  onContinueToCheckoutPreview,
}: {
  activeHold: SeatHoldGroupDto | null;
  selectedCount: number;
  maxHoldExtensions?: number;
  isHoldExpired: boolean;
  isCreatingHold: boolean;
  isExtendingHold: boolean;
  isReleasingHold: boolean;
  isCreatingBooking?: boolean;
  onCreateHold: () => void;
  onExtendHold: () => void;
  onReleaseHold: () => void;
  onContinueToCheckoutPreview: () => void;
}) {
  const [confirmingRelease, setConfirmingRelease] = useState(false);

  if (activeHold && !isHoldExpired) {
    const canExtend = activeHold.extensionCount < maxHoldExtensions;

    return (
      <div className="space-y-2.5">
        <Button
          type="button"
          className="w-full"
          disabled={isReleasingHold || isCreatingBooking}
          onClick={onContinueToCheckoutPreview}
        >
          {isCreatingBooking ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          ) : null}
          <span>{isCreatingBooking ? 'Preparing Checkout...' : 'Continue to Booking Summary'}</span>
          {!isCreatingBooking ? <ArrowRight className="h-4 w-4" aria-hidden="true" /> : null}
        </Button>

        {canExtend ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="w-full"
            disabled={isExtendingHold || isReleasingHold}
            onClick={onExtendHold}
          >
            {isExtendingHold ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Clock className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>
              {isExtendingHold
                ? 'Extending hold...'
                : `Extend Hold (${activeHold.extensionCount}/${maxHoldExtensions} used)`}
            </span>
          </Button>
        ) : null}

        {confirmingRelease ? (
          <div className="border-destructive/40 bg-destructive/10 space-y-2 rounded-lg border p-3 text-xs">
            <p className="font-medium">Release your held seats so other guests can book them?</p>
            <div className="flex gap-2">
              <Button
                type="button"
                size="xs"
                variant="destructive"
                className="flex-1"
                disabled={isReleasingHold}
                onClick={() => {
                  setConfirmingRelease(false);
                  onReleaseHold();
                }}
              >
                {isReleasingHold ? 'Releasing...' : 'Confirm Release'}
              </Button>
              <Button
                type="button"
                size="xs"
                variant="outline"
                className="flex-1"
                disabled={isReleasingHold}
                onClick={() => setConfirmingRelease(false)}
              >
                Keep Hold
              </Button>
            </div>
          </div>
        ) : (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="text-muted-foreground hover:text-destructive w-full"
            disabled={isReleasingHold}
            onClick={() => setConfirmingRelease(true)}
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Release Hold & Change Seats</span>
          </Button>
        )}
      </div>
    );
  }

  return (
    <Button
      type="button"
      className="w-full"
      disabled={selectedCount === 0 || isCreatingHold}
      onClick={onCreateHold}
    >
      {isCreatingHold ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
      <span>
        {isCreatingHold
          ? 'Holding seats...'
          : selectedCount === 0
            ? 'Select Seats to Continue'
            : `Hold ${selectedCount} ${selectedCount === 1 ? 'Seat' : 'Seats'} Temporarily`}
      </span>
    </Button>
  );
}
