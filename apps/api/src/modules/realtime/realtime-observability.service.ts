import { Injectable } from '@nestjs/common';
import { eq, inArray, notifications, realtimeOutboxEvents, sql } from '@scenovix/database';
import type { RealtimeObservabilitySnapshotDto } from '@scenovix/shared';

import { DatabaseService } from '../../database/database.service';
import { MailService } from '../notifications/mail.service';
import { EventOutboxProcessor } from './event-outbox.processor';
import { RealtimeConnectionRegistry } from './realtime-connection-registry.service';
import { RealtimePresenceService } from './realtime-presence.service';
import { RealtimeRedisService } from './realtime-redis.service';

@Injectable()
export class RealtimeObservabilityService {
  constructor(
    private readonly databaseService: DatabaseService,
    private readonly connectionRegistry: RealtimeConnectionRegistry,
    private readonly presenceService: RealtimePresenceService,
    private readonly outboxProcessor: EventOutboxProcessor,
    private readonly redisService: RealtimeRedisService,
    private readonly mailService: MailService,
  ) {}

  async getSnapshot(): Promise<RealtimeObservabilitySnapshotDto> {
    const db = this.databaseService.getClient();

    const [statusCounts, oldestPendingRows, failedNotifRows] = await Promise.all([
      db
        .select({
          status: realtimeOutboxEvents.status,
          count: sql<number>`count(*)::int`,
        })
        .from(realtimeOutboxEvents)
        .groupBy(realtimeOutboxEvents.status),
      db
        .select({
          createdAt: realtimeOutboxEvents.createdAt,
        })
        .from(realtimeOutboxEvents)
        .where(inArray(realtimeOutboxEvents.status, ['PENDING', 'FAILED']))
        .limit(1),
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(notifications)
        .where(eq(notifications.deliveryStatus, 'FAILED')),
    ]);

    const countMap = new Map(statusCounts.map((r) => [r.status, r.count]));
    const oldestPending = oldestPendingRows[0]?.createdAt ?? null;
    const oldestPendingAgeSeconds = oldestPending
      ? Math.max(0, Math.round((Date.now() - oldestPending.getTime()) / 1000))
      : null;

    return {
      connections: this.connectionRegistry.getConnectionStats(),
      presence: this.presenceService.getApproximatePresence(),
      outbox: {
        pendingCount: countMap.get('PENDING') ?? 0,
        processingCount: countMap.get('PROCESSING') ?? 0,
        deliveredCount: countMap.get('DELIVERED') ?? 0,
        failedCount: countMap.get('FAILED') ?? 0,
        deadLetterCount: countMap.get('DEAD_LETTER') ?? 0,
        oldestPendingAgeSeconds,
        workerRunning: this.outboxProcessor.isWorkerRunning(),
      },
      redis: this.redisService.getHealthStatus(),
      notifications: {
        failedDeliveryCount: failedNotifRows[0]?.count ?? 0,
        emailTransportConfigured: this.mailService.isConfigured(),
      },
    };
  }
}
