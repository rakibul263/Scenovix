import { Injectable, Logger, Optional } from '@nestjs/common';
import type { ScenovixRealtimeEventType } from '@scenovix/shared';
import type { Server } from 'socket.io';

import { RealtimeRoomBuilder } from '../realtime/realtime.constants';
import { RealtimeEventPublisher } from '../realtime/realtime-event-publisher.service';

export type PosRealtimeEventType =
  | 'pos.shift.updated'
  | 'pos.sale.created'
  | 'pos.sale.cancelled'
  | 'pos.sale.refunded'
  | 'pos.receipt.printed'
  | 'pos.reconciliation.updated';

export interface PosRealtimeEventPayload {
  eventType: PosRealtimeEventType;
  branchId: string;
  shiftId?: string | null;
  bookingId?: string | null;
  terminalId?: string | null;
  summary?: Record<string, unknown>;
  emittedAt: string;
}

export function buildBranchPosRoom(branchId: string): string {
  return `branch:${branchId}`;
}

const CANONICAL_POS_EVENT_MAP: Record<PosRealtimeEventType, ScenovixRealtimeEventType> = {
  'pos.sale.created': 'pos.sale.completed',
  'pos.sale.cancelled': 'pos.sale.cancelled',
  'pos.sale.refunded': 'pos.sale.refunded',
  'pos.shift.updated': 'pos.shift.updated',
  'pos.receipt.printed': 'pos.receipt.printed',
  'pos.reconciliation.updated': 'pos.cash.reconciled',
};

@Injectable()
export class PosRealtimeService {
  private readonly logger = new Logger(PosRealtimeService.name);
  private server: Server | null = null;

  constructor(@Optional() private readonly realtimePublisher?: RealtimeEventPublisher) {}

  attachServer(server: Server): void {
    this.server = server;
  }

  emitBranchEventAfterCommit(
    eventType: PosRealtimeEventType,
    branchId: string,
    details?: {
      shiftId?: string | null;
      bookingId?: string | null;
      terminalId?: string | null;
      summary?: Record<string, unknown>;
      canonicalOverride?: ScenovixRealtimeEventType;
    },
  ): void {
    const payload: PosRealtimeEventPayload = {
      eventType,
      branchId,
      shiftId: details?.shiftId ?? null,
      bookingId: details?.bookingId ?? null,
      terminalId: details?.terminalId ?? null,
      summary: details?.summary,
      emittedAt: new Date().toISOString(),
    };

    if (this.server) {
      try {
        this.server.to(buildBranchPosRoom(branchId)).emit(eventType, payload);
      } catch (error) {
        const msg = error instanceof Error ? error.message : 'Unknown broadcast failure';
        this.logger.warn(`Failed broadcasting POS event ${eventType}: ${msg}`);
      }
    }

    if (this.realtimePublisher) {
      const canonicalType = details?.canonicalOverride ?? CANONICAL_POS_EVENT_MAP[eventType];
      const aggregateType = details?.bookingId
        ? 'BOOKING'
        : details?.shiftId
          ? 'POS_SHIFT'
          : 'BRANCH';
      const aggregateId = details?.bookingId ?? details?.shiftId ?? branchId;

      this.realtimePublisher.publishImmediate({
        eventType: canonicalType,
        aggregateType,
        aggregateId,
        branchId,
        targetRooms: [RealtimeRoomBuilder.branch(branchId), RealtimeRoomBuilder.adminGlobal()],
        payload: { ...payload },
      });
    }
  }
}
