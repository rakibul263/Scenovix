import { Injectable, Optional } from '@nestjs/common';
import type {
  CanonicalSeatStateValue,
  RealtimeSeatUpdatePayloadDto,
  ScenovixRealtimeEventType,
} from '@scenovix/shared';
import type { Server } from 'socket.io';

import { EventOutboxProcessor } from '../realtime/event-outbox.processor';
import { RealtimeRoomBuilder } from '../realtime/realtime.constants';
import { RealtimeEventPublisher } from '../realtime/realtime-event-publisher.service';
import type { DbExecutor } from './inventory-initialization.service';

export interface PostCommitSeatChange {
  seatId: string;
  seatLabel: string;
  state: CanonicalSeatStateValue;
  expiresAt: string | null;
  seatVersion: number;
}

const CANONICAL_SEAT_EVENT_MAP: Record<
  RealtimeSeatUpdatePayloadDto['eventType'],
  ScenovixRealtimeEventType
> = {
  'seat.held': 'seat.hold.created',
  'seat.released': 'seat.hold.released',
  'seat.hold.expired': 'seat.hold.expired',
  'seat.sold': 'seat.sold',
  'seat.blocked': 'seat.blocked',
  'seat.availability.updated': 'seat.inventory.updated',
};

@Injectable()
export class SeatRealtimeService {
  private server: Server | null = null;
  private readonly listeners = new Set<(payload: RealtimeSeatUpdatePayloadDto) => void>();

  constructor(
    @Optional() private readonly realtimePublisher?: RealtimeEventPublisher,
    @Optional() private readonly outboxProcessor?: EventOutboxProcessor,
  ) {}

  registerServer(server: Server): void {
    this.server = server;
  }

  onSeatUpdate(listener: (payload: RealtimeSeatUpdatePayloadDto) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  async enqueueOutboxWithinTx(
    tx: DbExecutor,
    input: {
      eventType: RealtimeSeatUpdatePayloadDto['eventType'];
      showtimeId: string;
      branchId?: string | null;
      eventVersion: number;
      seats: PostCommitSeatChange[];
      correlationId?: string | null;
    },
  ): Promise<void> {
    if (!this.realtimePublisher || input.seats.length === 0) {
      return;
    }

    const canonicalType = CANONICAL_SEAT_EVENT_MAP[input.eventType] ?? 'seat.inventory.updated';
    const targetRooms = [RealtimeRoomBuilder.showtime(input.showtimeId)];
    if (input.branchId) {
      targetRooms.push(RealtimeRoomBuilder.branch(input.branchId));
    }

    await this.realtimePublisher.enqueueOutboxWithinTx(tx, {
      eventType: canonicalType,
      aggregateType: 'SHOWTIME',
      aggregateId: input.showtimeId,
      branchId: input.branchId ?? null,
      showtimeId: input.showtimeId,
      sequence: input.eventVersion,
      correlationId: input.correlationId ?? null,
      targetRooms,
      payload: {
        eventType: input.eventType,
        showtimeId: input.showtimeId,
        eventVersion: input.eventVersion,
        seats: input.seats,
      },
    });
  }

  emitAfterCommit(input: {
    eventType: RealtimeSeatUpdatePayloadDto['eventType'];
    showtimeId: string;
    branchId?: string | null;
    eventVersion: number;
    seats: PostCommitSeatChange[];
    correlationId?: string | null;
    outboxEnqueued?: boolean;
  }): void {
    if (input.seats.length === 0) {
      return;
    }

    const payload: RealtimeSeatUpdatePayloadDto = {
      eventType: input.eventType,
      showtimeId: input.showtimeId,
      eventVersion: input.eventVersion,
      occurredAt: new Date().toISOString(),
      seats: input.seats,
    };

    const room = RealtimeRoomBuilder.showtime(input.showtimeId);
    if (this.server) {
      this.server.to(room).emit(input.eventType, payload);
      this.server.to(room).emit('seat.availability.updated', payload);
    }

    if (input.outboxEnqueued && this.outboxProcessor) {
      this.outboxProcessor.scheduleImmediateFlush();
    } else if (this.realtimePublisher) {
      const canonicalType = CANONICAL_SEAT_EVENT_MAP[input.eventType] ?? 'seat.inventory.updated';
      const targetRooms = [room];
      if (input.branchId) {
        targetRooms.push(RealtimeRoomBuilder.branch(input.branchId));
      }
      this.realtimePublisher.publishImmediate({
        eventType: canonicalType,
        aggregateType: 'SHOWTIME',
        aggregateId: input.showtimeId,
        branchId: input.branchId ?? null,
        showtimeId: input.showtimeId,
        sequence: input.eventVersion,
        correlationId: input.correlationId ?? null,
        targetRooms,
        payload: { ...payload },
      });
    }

    for (const listener of this.listeners) {
      listener(payload);
    }
  }
}
