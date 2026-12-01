import { ConflictException, Injectable } from '@nestjs/common';
import {
  type CanonicalSeatStateValue,
  InventoryErrorCode,
  type SeatInventoryStateValue,
} from '@scenovix/shared';

const ALLOWED_TRANSITIONS: Record<CanonicalSeatStateValue, readonly CanonicalSeatStateValue[]> = {
  AVAILABLE: ['HELD', 'BLOCKED', 'UNAVAILABLE'],
  HELD: ['AVAILABLE', 'SOLD'],
  SOLD: [],
  BLOCKED: ['AVAILABLE', 'UNAVAILABLE'],
  UNAVAILABLE: ['AVAILABLE', 'BLOCKED'],
};

@Injectable()
export class SeatStateMachineService {
  normalizeState(state: SeatInventoryStateValue | string): CanonicalSeatStateValue {
    if (state === 'BOOKED' || state === 'SOLD') {
      return 'SOLD';
    }
    if (state === 'HELD') {
      return 'HELD';
    }
    if (state === 'BLOCKED') {
      return 'BLOCKED';
    }
    if (state === 'UNAVAILABLE') {
      return 'UNAVAILABLE';
    }
    return 'AVAILABLE';
  }

  canTransition(
    fromState: SeatInventoryStateValue | string,
    toState: CanonicalSeatStateValue,
  ): boolean {
    const normalizedFrom = this.normalizeState(fromState);
    return ALLOWED_TRANSITIONS[normalizedFrom].includes(toState);
  }

  assertCanTransition(
    fromState: SeatInventoryStateValue | string,
    toState: CanonicalSeatStateValue,
    seatLabel: string,
  ): void {
    const normalizedFrom = this.normalizeState(fromState);
    if (this.canTransition(normalizedFrom, toState)) {
      return;
    }

    if (normalizedFrom === 'SOLD') {
      throw new ConflictException({
        error: InventoryErrorCode.SeatAlreadySold,
        message: `Seat ${seatLabel} is already sold and cannot transition to ${toState}.`,
      });
    }

    if (normalizedFrom === 'HELD') {
      throw new ConflictException({
        error: InventoryErrorCode.SeatAlreadyHeld,
        message: `Seat ${seatLabel} currently has an active hold.`,
      });
    }

    if (normalizedFrom === 'BLOCKED') {
      throw new ConflictException({
        error: InventoryErrorCode.SeatBlocked,
        message: `Seat ${seatLabel} is administratively blocked.`,
      });
    }

    if (normalizedFrom === 'UNAVAILABLE') {
      throw new ConflictException({
        error: InventoryErrorCode.SeatUnavailable,
        message: `Seat ${seatLabel} is currently unavailable.`,
      });
    }

    throw new ConflictException({
      error: InventoryErrorCode.InvalidSeatSelection,
      message: `Seat ${seatLabel} cannot transition from ${normalizedFrom} to ${toState}.`,
    });
  }
}
