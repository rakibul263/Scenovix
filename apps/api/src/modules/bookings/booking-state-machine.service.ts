import { ConflictException, Injectable } from '@nestjs/common';
import { BookingErrorCode, type BookingStatusValue } from '@scenovix/shared';

const ALLOWED_BOOKING_TRANSITIONS: Record<BookingStatusValue, readonly BookingStatusValue[]> = {
  PENDING: ['CONFIRMED', 'FAILED', 'EXPIRED', 'CANCELLED'],
  FAILED: ['CONFIRMED', 'EXPIRED', 'CANCELLED'],
  EXPIRED: ['CONFIRMED'],
  CONFIRMED: ['CANCELLED', 'REFUND_PENDING', 'PARTIALLY_REFUNDED', 'REFUNDED'],
  REFUND_PENDING: ['PARTIALLY_REFUNDED', 'REFUNDED', 'CONFIRMED'],
  PARTIALLY_REFUNDED: ['REFUND_PENDING', 'REFUNDED'],
  REFUNDED: [],
  CANCELLED: [],
};

@Injectable()
export class BookingStateMachineService {
  canTransition(from: BookingStatusValue | null, to: BookingStatusValue): boolean {
    if (from === null) {
      return to === 'PENDING';
    }
    return ALLOWED_BOOKING_TRANSITIONS[from].includes(to);
  }

  assertCanTransition(
    from: BookingStatusValue | null,
    to: BookingStatusValue,
    bookingReference: string,
  ): void {
    if (this.canTransition(from, to)) {
      return;
    }

    throw new ConflictException({
      error: BookingErrorCode.InvalidBookingTransition,
      message: `Booking ${bookingReference} cannot transition from ${from ?? 'NEW'} to ${to}.`,
    });
  }
}
