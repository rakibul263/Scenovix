import { ConflictException, Injectable } from '@nestjs/common';
import { BookingErrorCode, type PaymentStatusValue } from '@scenovix/shared';

const ALLOWED_PAYMENT_TRANSITIONS: Record<PaymentStatusValue, readonly PaymentStatusValue[]> = {
  PENDING: ['PROCESSING', 'PAID', 'FAILED', 'CANCELLED', 'EXPIRED'],
  PROCESSING: ['PAID', 'FAILED', 'CANCELLED', 'EXPIRED'],
  PAID: ['REFUND_PENDING', 'PARTIALLY_REFUNDED', 'REFUNDED'],
  FAILED: [],
  CANCELLED: [],
  EXPIRED: ['PAID'],
  REFUND_PENDING: ['PARTIALLY_REFUNDED', 'REFUNDED', 'PAID'],
  PARTIALLY_REFUNDED: ['REFUND_PENDING', 'REFUNDED'],
  REFUNDED: [],
};

@Injectable()
export class PaymentStateMachineService {
  canTransition(from: PaymentStatusValue | null, to: PaymentStatusValue): boolean {
    if (from === null) {
      return to === 'PENDING' || to === 'PROCESSING';
    }
    if (from === to) {
      return true;
    }
    return ALLOWED_PAYMENT_TRANSITIONS[from].includes(to);
  }

  assertCanTransition(
    from: PaymentStatusValue | null,
    to: PaymentStatusValue,
    paymentId: string,
  ): void {
    if (this.canTransition(from, to)) {
      return;
    }

    throw new ConflictException({
      error: BookingErrorCode.InvalidPaymentTransition,
      message: `Payment ${paymentId} cannot transition from ${from ?? 'NEW'} to ${to}.`,
    });
  }
}
