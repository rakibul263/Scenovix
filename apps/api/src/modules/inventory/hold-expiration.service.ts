import { Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import {
  and,
  asc,
  eq,
  inArray,
  isNull,
  lte,
  seatHolds,
  showtimes,
  showtimeSeats,
  sql,
} from '@scenovix/database';

import { DatabaseService } from '../../database/database.service';
import { InventoryAuditService } from './inventory-audit.service';
import { type PostCommitSeatChange, SeatRealtimeService } from './seat-realtime.service';

@Injectable()
export class HoldExpirationService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(HoldExpirationService.name);
  private intervalHandle: NodeJS.Timeout | null = null;
  private isRunning = false;

  constructor(
    private readonly databaseService: DatabaseService,
    private readonly seatRealtimeService: SeatRealtimeService,
    private readonly inventoryAuditService: InventoryAuditService,
  ) {}

  onModuleInit(): void {
    if (process.env.NODE_ENV === 'test' && process.env.ENABLE_HOLD_WORKER_IN_TEST !== 'true') {
      return;
    }
    if (process.env.ENABLE_BACKGROUND_WORKERS === 'false') {
      return;
    }

    const pollMs = Math.max(2000, Number(process.env.HOLD_EXPIRATION_POLL_MS ?? 10_000));
    this.intervalHandle = setInterval(() => {
      void this.expireOverdueHolds().catch((err) => {
        this.logger.warn(
          `Hold expiration sweep failed: ${err instanceof Error ? err.message : 'unknown error'}`,
        );
      });
    }, pollMs);
    this.intervalHandle.unref();
  }

  onModuleDestroy(): void {
    if (this.intervalHandle) {
      clearInterval(this.intervalHandle);
      this.intervalHandle = null;
    }
  }

  async expireOverdueHolds(batchSize = 100): Promise<{
    expiredHoldCount: number;
    restoredSeatCount: number;
    expiredHoldIds: string[];
  }> {
    if (this.isRunning) {
      return { expiredHoldCount: 0, restoredSeatCount: 0, expiredHoldIds: [] };
    }

    this.isRunning = true;
    try {
      const db = this.databaseService.getClient();

      const committed = await db.transaction(async (tx) => {
        const nowRes = await tx.execute<{ db_now: string | Date }>(sql`SELECT NOW() AS db_now`);
        const dbNow = nowRes.rows?.[0]?.db_now ? new Date(nowRes.rows[0].db_now) : new Date();

        const overdueHolds = await tx
          .select()
          .from(seatHolds)
          .where(
            and(
              isNull(seatHolds.releasedAt),
              eq(seatHolds.status, 'ACTIVE'),
              lte(seatHolds.expiresAt, dbNow),
            ),
          )
          .orderBy(asc(seatHolds.showtimeId), asc(seatHolds.seatId))
          .limit(batchSize)
          .for('update', { skipLocked: true });

        if (overdueHolds.length === 0) {
          return {
            expiredHoldIds: [] as string[],
            restoredSeatCount: 0,
            eventsByShowtime: new Map<
              string,
              { eventVersion: number; seats: PostCommitSeatChange[] }
            >(),
          };
        }

        const holdsByShowtime = new Map<string, Array<typeof seatHolds.$inferSelect>>();
        for (const h of overdueHolds) {
          const list = holdsByShowtime.get(h.showtimeId) ?? [];
          list.push(h);
          holdsByShowtime.set(h.showtimeId, list);
        }

        const expiredHoldIds = overdueHolds.map((h) => h.id);
        await tx
          .update(seatHolds)
          .set({
            status: 'EXPIRED',
            releasedAt: dbNow,
          })
          .where(inArray(seatHolds.id, expiredHoldIds));

        let restoredSeatCount = 0;
        const eventsByShowtime = new Map<
          string,
          { eventVersion: number; seats: PostCommitSeatChange[] }
        >();

        for (const [showtimeId, group] of holdsByShowtime.entries()) {
          const seatIds = Array.from(new Set(group.map((g) => g.seatId))).sort();

          // Lock inventory seats cleanly in sorted order and only restore seats still marked HELD.
          const lockedSeats = await tx
            .select()
            .from(showtimeSeats)
            .where(
              and(eq(showtimeSeats.showtimeId, showtimeId), inArray(showtimeSeats.seatId, seatIds)),
            )
            .orderBy(asc(showtimeSeats.seatId))
            .for('update');

          // Never restore a seat already attached to a booking; only expire unattached HELD seats.
          const heldSeatIds = lockedSeats
            .filter((s) => s.status === 'HELD' && s.bookingId === null)
            .map((s) => s.seatId);

          let restoredSeats: Array<typeof showtimeSeats.$inferSelect> = [];
          if (heldSeatIds.length > 0) {
            restoredSeats = await tx
              .update(showtimeSeats)
              .set({
                status: 'AVAILABLE',
                version: sql`${showtimeSeats.version} + 1`,
              })
              .where(
                and(
                  eq(showtimeSeats.showtimeId, showtimeId),
                  inArray(showtimeSeats.seatId, heldSeatIds),
                ),
              )
              .returning();
          }

          restoredSeatCount += restoredSeats.length;

          const [bumped] = await tx
            .update(showtimes)
            .set({ inventoryVersion: sql`${showtimes.inventoryVersion} + 1` })
            .where(eq(showtimes.id, showtimeId))
            .returning({ inventoryVersion: showtimes.inventoryVersion });

          if (restoredSeats.length > 0) {
            const seatChanges: PostCommitSeatChange[] = restoredSeats.map((s) => ({
              seatId: s.seatId,
              seatLabel: s.seatLabelSnapshot ?? s.seatId,
              state: 'AVAILABLE',
              expiresAt: null,
              seatVersion: s.version,
            }));
            eventsByShowtime.set(showtimeId, {
              eventVersion: bumped?.inventoryVersion ?? 1,
              seats: seatChanges,
            });
            await this.seatRealtimeService.enqueueOutboxWithinTx(tx, {
              eventType: 'seat.hold.expired',
              showtimeId,
              eventVersion: bumped?.inventoryVersion ?? 1,
              seats: seatChanges,
            });
          }
        }

        return { expiredHoldIds, restoredSeatCount, eventsByShowtime };
      });

      // Emit Socket.IO availability updates strictly AFTER transaction commit.
      for (const [showtimeId, evt] of committed.eventsByShowtime.entries()) {
        this.seatRealtimeService.emitAfterCommit({
          eventType: 'seat.hold.expired',
          showtimeId,
          eventVersion: evt.eventVersion,
          seats: evt.seats,
          outboxEnqueued: true,
        });
      }

      if (committed.expiredHoldIds.length > 0) {
        await this.inventoryAuditService.record({
          action: 'SEAT_HOLDS_EXPIRED',
          resourceType: 'seat_hold_batch',
          resourceId: committed.expiredHoldIds[0]!,
          afterState: {
            expiredHoldCount: committed.expiredHoldIds.length,
            restoredSeatCount: committed.restoredSeatCount,
          },
        });
      }

      return {
        expiredHoldCount: committed.expiredHoldIds.length,
        restoredSeatCount: committed.restoredSeatCount,
        expiredHoldIds: committed.expiredHoldIds,
      };
    } finally {
      this.isRunning = false;
    }
  }
}
