import { Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { and, asc, desc, eq, inArray, lte, realtimeOutboxEvents, sql } from '@scenovix/database';
import type {
  RealtimeAggregateType,
  RealtimeOutboxEventDto,
  RealtimeOutboxStatusValue,
} from '@scenovix/shared';

import { DatabaseService } from '../../database/database.service';
import { RealtimeEventPublisher } from './realtime-event-publisher.service';

@Injectable()
export class EventOutboxProcessor implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(EventOutboxProcessor.name);
  private intervalHandle: NodeJS.Timeout | null = null;
  private isProcessing = false;
  private flushQueued = false;
  private activeFlushPromise: Promise<unknown> | null = null;
  private testPublishInterceptor: ((eventId: string, eventType: string) => void) | null = null;

  constructor(
    private readonly databaseService: DatabaseService,
    private readonly publisher: RealtimeEventPublisher,
  ) {}

  onModuleInit(): void {
    if (process.env.NODE_ENV === 'test' && process.env.ENABLE_OUTBOX_WORKER_IN_TEST !== 'true') {
      return;
    }
    if (process.env.ENABLE_BACKGROUND_WORKERS === 'false') {
      return;
    }

    const pollMs = Math.max(500, Number(process.env.REALTIME_OUTBOX_POLL_MS ?? 2_000));
    this.intervalHandle = setInterval(() => {
      void this.processPendingBatch().catch((err) => {
        this.logger.warn(
          `Outbox poll iteration failed: ${err instanceof Error ? err.message : 'unknown error'}`,
        );
      });
    }, pollMs);
    this.intervalHandle.unref();
  }

  async onModuleDestroy(): Promise<void> {
    if (this.intervalHandle) {
      clearInterval(this.intervalHandle);
      this.intervalHandle = null;
    }
    if (this.activeFlushPromise) {
      await this.activeFlushPromise.catch(() => undefined);
    }
  }

  isWorkerRunning(): boolean {
    return this.isProcessing || Boolean(this.intervalHandle);
  }

  /**
   * Allows integration tests to deterministically simulate transient publish errors.
   */
  setPublishInterceptorForTests(
    interceptor: ((eventId: string, eventType: string) => void) | null,
  ): void {
    this.testPublishInterceptor = interceptor;
  }

  scheduleImmediateFlush(): void {
    const run = async () => {
      try {
        await this.processPendingBatch();
      } catch (err) {
        this.logger.warn(
          `Immediate outbox flush error: ${err instanceof Error ? err.message : 'unknown'}`,
        );
      }
    };

    if (process.env.NODE_ENV === 'test' && process.env.ENABLE_OUTBOX_WORKER_IN_TEST !== 'true') {
      const p = run();
      this.activeFlushPromise = p;
      void p.finally(() => {
        if (this.activeFlushPromise === p) this.activeFlushPromise = null;
      });
      return;
    }

    if (this.isProcessing) {
      this.flushQueued = true;
      return;
    }
    queueMicrotask(() => {
      const p = run();
      this.activeFlushPromise = p;
      void p.finally(() => {
        if (this.activeFlushPromise === p) this.activeFlushPromise = null;
      });
    });
  }

  async flushAfterCommit(): Promise<void> {
    try {
      await this.processPendingBatch();
    } catch (err) {
      this.logger.warn(
        `Post-commit outbox flush warning: ${err instanceof Error ? err.message : 'unknown'}`,
      );
    }
  }

  async processPendingBatch(batchSize = 50): Promise<{
    claimed: number;
    delivered: number;
    failed: number;
    deadLettered: number;
  }> {
    if (this.isProcessing) {
      this.flushQueued = true;
      return { claimed: 0, delivered: 0, failed: 0, deadLettered: 0 };
    }

    this.isProcessing = true;
    let delivered = 0;
    let failed = 0;
    let deadLettered = 0;

    try {
      const db = this.databaseService.getClient();
      const claimedRows = await db.transaction(async (tx) => {
        const nowRes = await tx.execute<{ db_now: string | Date }>(sql`SELECT NOW() AS db_now`);
        const dbNow = nowRes.rows?.[0]?.db_now ? new Date(nowRes.rows[0].db_now) : new Date();
        const staleLeaseCutoff = new Date(dbNow.getTime() - 120_000);

        // Recover stale PROCESSING claims from crashed worker processes after lease timeout.
        await tx
          .update(realtimeOutboxEvents)
          .set({
            status: 'FAILED',
            failedAt: dbNow,
            nextAttemptAt: dbNow,
            lastError: 'Recovered stale PROCESSING lease after worker interruption.',
          })
          .where(
            and(
              eq(realtimeOutboxEvents.status, 'PROCESSING'),
              lte(realtimeOutboxEvents.updatedAt, staleLeaseCutoff),
            ),
          );

        const candidates = await tx
          .select()
          .from(realtimeOutboxEvents)
          .where(
            and(
              inArray(realtimeOutboxEvents.status, ['PENDING', 'FAILED']),
              lte(realtimeOutboxEvents.nextAttemptAt, dbNow),
            ),
          )
          .orderBy(asc(realtimeOutboxEvents.createdAt))
          .limit(batchSize)
          .for('update', { skipLocked: true });

        if (candidates.length === 0) {
          return [];
        }

        const claimedIds = candidates.map((c) => c.id);
        return tx
          .update(realtimeOutboxEvents)
          .set({
            status: 'PROCESSING',
            attempts: sql`${realtimeOutboxEvents.attempts} + 1`,
          })
          .where(inArray(realtimeOutboxEvents.id, claimedIds))
          .returning();
      });

      for (const row of claimedRows) {
        try {
          if (this.testPublishInterceptor) {
            this.testPublishInterceptor(row.id, row.eventType);
          }

          const rawPayload = row.payload ?? {};
          const legacyAliases = Array.isArray(rawPayload._legacyAliases)
            ? (rawPayload._legacyAliases as string[])
            : undefined;
          const cleanPayload = { ...rawPayload };
          delete cleanPayload._legacyAliases;

          this.publisher.publishImmediate({
            eventId: row.id,
            eventType: row.eventType,
            schemaVersion: row.schemaVersion,
            aggregateType: row.aggregateType as RealtimeAggregateType,
            aggregateId: row.aggregateId,
            branchId: row.branchId,
            showtimeId: row.showtimeId,
            sequence: row.sequenceNumber,
            correlationId: row.correlationId,
            targetRooms: Array.isArray(row.targetRooms) ? row.targetRooms : [],
            payload: cleanPayload,
            legacyAliases,
          });

          await db
            .update(realtimeOutboxEvents)
            .set({
              status: 'DELIVERED',
              deliveredAt: new Date(),
              lastError: null,
            })
            .where(eq(realtimeOutboxEvents.id, row.id));

          delivered += 1;
        } catch (err) {
          const message = err instanceof Error ? err.message : 'Outbox publish error';
          const exhausted = row.attempts >= row.maxAttempts;
          const nextStatus: RealtimeOutboxStatusValue = exhausted ? 'DEAD_LETTER' : 'FAILED';
          const backoffMs = Math.min(300_000, 1_500 * Math.pow(2, Math.max(0, row.attempts - 1)));
          const nextAttemptAt = new Date(Date.now() + backoffMs);

          await db
            .update(realtimeOutboxEvents)
            .set({
              status: nextStatus,
              failedAt: new Date(),
              nextAttemptAt,
              lastError: message.slice(0, 1000),
            })
            .where(eq(realtimeOutboxEvents.id, row.id));

          if (exhausted) {
            deadLettered += 1;
            this.logger.error(
              `Outbox event ${row.id} (${row.eventType}) moved to DEAD_LETTER after ${row.attempts} attempts: ${message}`,
            );
          } else {
            failed += 1;
            this.logger.warn(
              `Outbox event ${row.id} (${row.eventType}) attempt ${row.attempts} failed: ${message}`,
            );
          }
        }
      }

      return {
        claimed: claimedRows.length,
        delivered,
        failed,
        deadLettered,
      };
    } finally {
      this.isProcessing = false;
      if (this.flushQueued) {
        this.flushQueued = false;
        queueMicrotask(() => {
          void this.processPendingBatch().catch(() => undefined);
        });
      }
    }
  }

  async listOutboxEvents(params?: {
    status?: RealtimeOutboxStatusValue;
    limit?: number;
  }): Promise<RealtimeOutboxEventDto[]> {
    const db = this.databaseService.getClient();
    const limit = Math.min(100, Math.max(1, params?.limit ?? 40));

    const rows = await db
      .select()
      .from(realtimeOutboxEvents)
      .where(params?.status ? eq(realtimeOutboxEvents.status, params.status) : undefined)
      .orderBy(desc(realtimeOutboxEvents.createdAt))
      .limit(limit);

    return rows.map((row) => ({
      id: row.id,
      eventType: row.eventType,
      schemaVersion: row.schemaVersion,
      aggregateType: row.aggregateType,
      aggregateId: row.aggregateId,
      sequenceNumber: row.sequenceNumber,
      branchId: row.branchId,
      showtimeId: row.showtimeId,
      status: row.status as RealtimeOutboxStatusValue,
      attempts: row.attempts,
      maxAttempts: row.maxAttempts,
      nextAttemptAt: row.nextAttemptAt.toISOString(),
      deliveredAt: row.deliveredAt ? row.deliveredAt.toISOString() : null,
      failedAt: row.failedAt ? row.failedAt.toISOString() : null,
      lastError: row.lastError,
      correlationId: row.correlationId,
      createdAt: row.createdAt.toISOString(),
    }));
  }

  async requeueOutboxEvent(eventId: string): Promise<boolean> {
    const db = this.databaseService.getClient();
    const updated = await db
      .update(realtimeOutboxEvents)
      .set({
        status: 'PENDING',
        attempts: 0,
        nextAttemptAt: new Date(),
        lastError: null,
      })
      .where(eq(realtimeOutboxEvents.id, eventId))
      .returning({ id: realtimeOutboxEvents.id });

    if (updated.length > 0) {
      this.scheduleImmediateFlush();
      return true;
    }
    return false;
  }
}
