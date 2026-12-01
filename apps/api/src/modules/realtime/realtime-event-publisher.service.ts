import { randomUUID } from 'node:crypto';

import { Injectable, Logger } from '@nestjs/common';
import { realtimeOutboxEvents, sql } from '@scenovix/database';
import type {
  RealtimeAggregateType,
  RealtimeEventEnvelope,
  ScenovixRealtimeEventType,
} from '@scenovix/shared';
import type { Namespace, Server } from 'socket.io';

import type { DbExecutor } from '../inventory/inventory-initialization.service';

export interface PublishRealtimeEventInput {
  eventId?: string;
  eventType: ScenovixRealtimeEventType | string;
  schemaVersion?: number;
  aggregateType: RealtimeAggregateType;
  aggregateId: string;
  branchId?: string | null;
  showtimeId?: string | null;
  sequence?: number | null;
  correlationId?: string | null;
  targetRooms: string[];
  payload: Record<string, unknown>;
  legacyAliases?: string[];
}

export interface EnqueueOutboxEventInput extends PublishRealtimeEventInput {
  idempotencyKey?: string | null;
  maxAttempts?: number;
}

@Injectable()
export class RealtimeEventPublisher {
  private readonly logger = new Logger(RealtimeEventPublisher.name);
  private readonly targets = new Set<Server | Namespace>();
  private readonly localListeners = new Set<(envelope: RealtimeEventEnvelope) => void>();

  registerServerTarget(target: Server | Namespace): void {
    this.targets.add(target);
  }

  unregisterServerTarget(target: Server | Namespace): void {
    this.targets.delete(target);
  }

  onEnvelopePublished(listener: (envelope: RealtimeEventEnvelope) => void): () => void {
    this.localListeners.add(listener);
    return () => {
      this.localListeners.delete(listener);
    };
  }

  buildEnvelope(input: PublishRealtimeEventInput): RealtimeEventEnvelope {
    return {
      eventId: input.eventId ?? randomUUID(),
      eventType: input.eventType,
      schemaVersion: input.schemaVersion ?? 1,
      timestamp: new Date().toISOString(),
      aggregateType: input.aggregateType,
      aggregateId: input.aggregateId,
      branchId: input.branchId ?? null,
      showtimeId: input.showtimeId ?? null,
      sequence: input.sequence ?? null,
      correlationId: input.correlationId ?? null,
      payload: input.payload,
    };
  }

  /**
   * Inserts an event into the durable transactional outbox inside the caller's
   * PostgreSQL transaction so committed business state changes are never silently lost.
   */
  async enqueueOutboxWithinTx(
    tx: DbExecutor,
    input: EnqueueOutboxEventInput,
  ): Promise<string | null> {
    const uniqueRooms = Array.from(new Set(input.targetRooms.filter(Boolean)));
    if (uniqueRooms.length === 0) {
      return null;
    }

    const outboxId = input.eventId ?? randomUUID();
    const values = {
      id: outboxId,
      eventType: input.eventType,
      schemaVersion: input.schemaVersion ?? 1,
      aggregateType: input.aggregateType,
      aggregateId: input.aggregateId,
      sequenceNumber: input.sequence ?? null,
      branchId: input.branchId ?? null,
      showtimeId: input.showtimeId ?? null,
      targetRooms: uniqueRooms,
      payload: {
        ...input.payload,
        ...(input.legacyAliases ? { _legacyAliases: input.legacyAliases } : {}),
      },
      correlationId: input.correlationId ?? null,
      idempotencyKey: input.idempotencyKey ?? null,
      status: 'PENDING' as const,
      attempts: 0,
      maxAttempts: input.maxAttempts ?? 5,
    };

    if (input.idempotencyKey) {
      const inserted = await tx
        .insert(realtimeOutboxEvents)
        .values(values)
        .onConflictDoNothing({
          target: realtimeOutboxEvents.idempotencyKey,
          where: sql`${realtimeOutboxEvents.idempotencyKey} IS NOT NULL`,
        })
        .returning({ id: realtimeOutboxEvents.id });
      return inserted[0]?.id ?? null;
    }

    const inserted = await tx
      .insert(realtimeOutboxEvents)
      .values(values)
      .returning({ id: realtimeOutboxEvents.id });

    return inserted[0]?.id ?? null;
  }

  /**
   * Publishes an event envelope to all connected Socket.IO targets and in-process subscribers.
   * Must only be called strictly AFTER PostgreSQL commit.
   */
  publishImmediate(input: PublishRealtimeEventInput): RealtimeEventEnvelope {
    const uniqueRooms = Array.from(new Set(input.targetRooms.filter(Boolean)));
    const envelope = this.buildEnvelope(input);

    if (uniqueRooms.length === 0) {
      return envelope;
    }

    for (const target of this.targets) {
      try {
        let emitter = target.to(uniqueRooms[0]!);
        for (let i = 1; i < uniqueRooms.length; i += 1) {
          emitter = emitter.to(uniqueRooms[i]!);
        }
        emitter.emit(envelope.eventType, envelope);
        emitter.emit('realtime.event', envelope);
      } catch (error) {
        const msg = error instanceof Error ? error.message : 'Socket broadcast failure';
        this.logger.warn(`Socket publish warning for ${envelope.eventType}: ${msg}`);
      }
    }

    for (const listener of this.localListeners) {
      try {
        listener(envelope);
      } catch (error) {
        this.logger.warn(
          `Local realtime listener error: ${error instanceof Error ? error.message : 'unknown'}`,
        );
      }
    }

    return envelope;
  }
}
