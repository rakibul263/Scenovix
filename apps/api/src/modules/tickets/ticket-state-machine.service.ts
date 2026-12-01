import { ConflictException, Injectable } from '@nestjs/common';
import type { TicketStatusValue } from '@scenovix/shared';

const ALLOWED_TICKET_TRANSITIONS: Record<TicketStatusValue, readonly TicketStatusValue[]> = {
  ISSUED: ['CHECKED_IN', 'CANCELLED', 'REFUNDED', 'EXPIRED', 'VOIDED'],
  CHECKED_IN: [],
  CANCELLED: [],
  REFUNDED: [],
  EXPIRED: [],
  VOIDED: [],
};

@Injectable()
export class TicketStateMachineService {
  canTransition(fromStatus: TicketStatusValue, toStatus: TicketStatusValue): boolean {
    if (fromStatus === toStatus) {
      return false;
    }
    return ALLOWED_TICKET_TRANSITIONS[fromStatus].includes(toStatus);
  }

  assertCanTransition(
    fromStatus: TicketStatusValue,
    toStatus: TicketStatusValue,
    ticketNumber?: string,
  ): void {
    if (!this.canTransition(fromStatus, toStatus)) {
      throw new ConflictException({
        error: 'INVALID_TICKET_TRANSITION',
        message: `Ticket ${ticketNumber ?? ''} cannot transition from ${fromStatus} to ${toStatus}.`,
      });
    }
  }
}
