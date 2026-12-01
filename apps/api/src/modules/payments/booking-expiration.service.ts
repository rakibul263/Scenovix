import { Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import {
  and,
  asc,
  bookings,
  bookingStatusHistory,
  desc,
  eq,
  inArray,
  lte,
  payments,
  showtimes,
  showtimeSeats,
  sql,
} from '@scenovix/database';

import { DatabaseService } from '../../database/database.service';
import { AuditService } from '../audit/audit.service';
import { BookingNotificationService } from '../bookings/booking-notification.service';
import { type PostCommitSeatChange, SeatRealtimeService } from '../inventory/seat-realtime.service';
import { EventOutboxProcessor } from '../realtime/event-outbox.processor';
import { RealtimeRoomBuilder } from '../realtime/realtime.constants';
import { RealtimeEventPublisher } from '../realtime/realtime-event-publisher.service';
import { PaymentService } from './payment.service';

@Injectable()
export class BookingExpirationService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(BookingExpirationService.name);
  private intervalHandle: NodeJS.Timeout | null = null;
  private isRunning = false;

  constructor(
    private readonly databaseService: DatabaseService,
    private readonly paymentService: PaymentService,
    private readonly seatRealtimeService: SeatRealtimeService,
    private readonly auditService: AuditService,
    private readonly notificationService: BookingNotificationService,
    private readonly realtimePublisher: RealtimeEventPublisher,
    private readonly outboxProcessor: EventOutboxProcessor,
  ) {}

  onModuleInit(): void {
    if (process.env.NODE_ENV === 'test' && process.env.ENABLE_BOOKING_WORKER_IN_TEST !== 'true') {
      return;
    }
    if (process.env.ENABLE_BACKGROUND_WORKERS === 'false') {
      return;
    }

    const pollMs = Math.max(5000, Number(process.env.BOOKING_EXPIRATION_POLL_MS ?? 15_000));
    this.intervalHandle = setInterval(() => {
      void this.expireOverdueBookings().catch((err) => {
        this.logger.warn(
          `Booking expiration sweep failed: ${err instanceof Error ? err.message : 'unknown error'}`,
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

  async expireOverdueBookings(batchSize = 50): Promise<{
    expiredBookingIds: string[];
    confirmedDuringPrecheckIds: string[];
    restoredSeatCount: number;
  }> {
    if (this.isRunning) {
      return { expiredBookingIds: [], confirmedDuringPrecheckIds: [], restoredSeatCount: 0 };
    }

    this.isRunning = true;
    try {
      const db = this.databaseService.getClient();
      const nowRes = await db.execute<{ db_now: string | Date }>(sql`SELECT NOW() AS db_now`);
      const dbNow = nowRes.rows?.[0]?.db_now ? new Date(nowRes.rows[0].db_now) : new Date();

      const candidates = await db
        .select()
        .from(bookings)
        .where(and(eq(bookings.status, 'PENDING'), lte(bookings.expiresAt, dbNow)))
        .orderBy(asc(bookings.expiresAt))
        .limit(batchSize);

      if (candidates.length === 0) {
        return { expiredBookingIds: [], confirmedDuringPrecheckIds: [], restoredSeatCount: 0 };
      }

      const confirmedDuringPrecheckIds: string[] = [];
      const expiredBookingIds: string[] = [];
      let restoredSeatCount = 0;

      for (const candidate of candidates) {
        // 1. Always verify active PROCESSING payments with gateway before expiring a pending booking
        const [latestProcessing] = await db
          .select()
          .from(payments)
          .where(and(eq(payments.bookingId, candidate.id), eq(payments.status, 'PROCESSING')))
          .orderBy(desc(payments.createdAt))
          .limit(1);

        if (latestProcessing) {
          try {
            const verification = await this.paymentService.reconcilePaymentWithGateway(
              latestProcessing,
              latestProcessing.validationId ?? undefined,
            );
            if (verification.verified) {
              confirmedDuringPrecheckIds.push(candidate.id);
              continue;
            }
          } catch (err) {
            this.logger.warn(
              `Pre-expiry verification deferred for ${candidate.bookingReference}: ${
                err instanceof Error ? err.message : 'network error'
              }`,
            );
            // If gateway verification temporarily errored while PROCESSING, keep booking alive until next check
            continue;
          }
        }

        // 2. Atomically lock candidate booking with SKIP LOCKED and release HELD seats
        const expiredOutcome = await db.transaction(async (tx) => {
          const txNowRes = await tx.execute<{ db_now: string | Date }>(sql`SELECT NOW() AS db_now`);
          const txNow = txNowRes.rows?.[0]?.db_now ? new Date(txNowRes.rows[0].db_now) : dbNow;

          const [lockedBooking] = await tx
            .select()
            .from(bookings)
            .where(
              and(
                eq(bookings.id, candidate.id),
                eq(bookings.status, 'PENDING'),
                lte(bookings.expiresAt, txNow),
              ),
            )
            .for('update', { skipLocked: true })
            .limit(1);

          if (!lockedBooking) {
            return null;
          }

          await tx
            .update(payments)
            .set({
              status: 'EXPIRED',
              failureReason: 'Checkout window expired before payment completion.',
            })
            .where(
              and(
                eq(payments.bookingId, lockedBooking.id),
                inArray(payments.status, ['PENDING', 'PROCESSING']),
              ),
            );

          const lockedSeats = await tx
            .select()
            .from(showtimeSeats)
            .where(
              and(
                eq(showtimeSeats.showtimeId, lockedBooking.showtimeId),
                eq(showtimeSeats.bookingId, lockedBooking.id),
              ),
            )
            .orderBy(asc(showtimeSeats.seatId))
            .for('update');

          const heldSeatIds = lockedSeats.filter((s) => s.status === 'HELD').map((s) => s.seatId);
          let realtimeEvt: {
            showtimeId: string;
            eventVersion: number;
            seats: PostCommitSeatChange[];
          } | null = null;

          if (heldSeatIds.length > 0) {
            const restored = await tx
              .update(showtimeSeats)
              .set({
                status: 'AVAILABLE',
                bookingId: null,
                version: sql`${showtimeSeats.version} + 1`,
              })
              .where(
                and(
                  eq(showtimeSeats.showtimeId, lockedBooking.showtimeId),
                  inArray(showtimeSeats.seatId, heldSeatIds),
                ),
              )
              .returning();

            const [bumped] = await tx
              .update(showtimes)
              .set({ inventoryVersion: sql`${showtimes.inventoryVersion} + 1` })
              .where(eq(showtimes.id, lockedBooking.showtimeId))
              .returning({ inventoryVersion: showtimes.inventoryVersion });

            realtimeEvt = {
              showtimeId: lockedBooking.showtimeId,
              eventVersion: bumped?.inventoryVersion ?? 1,
              seats: restored.map((s) => ({
                seatId: s.seatId,
                seatLabel: s.seatLabelSnapshot ?? s.seatId,
                state: 'AVAILABLE',
                expiresAt: null,
                seatVersion: s.version,
              })),
            };
          }

          await tx
            .update(bookings)
            .set({
              status: 'EXPIRED',
              paymentStatusSnapshot: 'EXPIRED',
            })
            .where(eq(bookings.id, lockedBooking.id));

          await tx.insert(bookingStatusHistory).values({
            bookingId: lockedBooking.id,
            fromStatus: 'PENDING',
            toStatus: 'EXPIRED',
            actorType: 'SYSTEM',
            reason: 'Pending booking payment window expired; seats released.',
            correlationId: lockedBooking.bookingReference,
          });

          if (realtimeEvt) {
            await this.seatRealtimeService.enqueueOutboxWithinTx(tx, {
              eventType: 'seat.hold.expired',
              branchId: lockedBooking.branchId,
              correlationId: lockedBooking.bookingReference,
              ...realtimeEvt,
            });
          }

          await this.realtimePublisher.enqueueOutboxWithinTx(tx, {
            eventType: 'booking.expired',
            aggregateType: 'BOOKING',
            aggregateId: lockedBooking.id,
            branchId: lockedBooking.branchId,
            showtimeId: lockedBooking.showtimeId,
            correlationId: lockedBooking.bookingReference,
            idempotencyKey: `booking.expired:${lockedBooking.id}`,
            targetRooms: [
              RealtimeRoomBuilder.booking(lockedBooking.id),
              RealtimeRoomBuilder.branch(lockedBooking.branchId),
              RealtimeRoomBuilder.adminGlobal(),
              ...(lockedBooking.customerId
                ? [RealtimeRoomBuilder.user(lockedBooking.customerId)]
                : []),
            ],
            payload: {
              bookingId: lockedBooking.id,
              bookingReference: lockedBooking.bookingReference,
              status: 'EXPIRED',
              restoredSeats: heldSeatIds.length,
            },
          });

          return {
            bookingId: lockedBooking.id,
            bookingReference: lockedBooking.bookingReference,
            branchId: lockedBooking.branchId,
            customerId: lockedBooking.customerId,
            restoredCount: heldSeatIds.length,
            realtimeEvt,
          };
        });

        if (expiredOutcome) {
          expiredBookingIds.push(expiredOutcome.bookingId);
          restoredSeatCount += expiredOutcome.restoredCount;

          if (expiredOutcome.realtimeEvt) {
            this.seatRealtimeService.emitAfterCommit({
              eventType: 'seat.hold.expired',
              ...expiredOutcome.realtimeEvt,
              outboxEnqueued: true,
            });
          } else {
            this.outboxProcessor.scheduleImmediateFlush();
          }

          await this.auditService.record({
            branchId: expiredOutcome.branchId,
            action: 'BOOKING_EXPIRED',
            resourceType: 'booking',
            resourceId: expiredOutcome.bookingId,
            afterState: {
              bookingReference: expiredOutcome.bookingReference,
              restoredSeats: expiredOutcome.restoredCount,
            },
          });

          await this.notificationService.notifyPostCommit({
            userId: expiredOutcome.customerId,
            type: 'BOOKING_EXPIRED',
            title: `Booking ${expiredOutcome.bookingReference} expired`,
            bookingId: expiredOutcome.bookingId,
            bookingReference: expiredOutcome.bookingReference,
          });
        }
      }

      return { expiredBookingIds, confirmedDuringPrecheckIds, restoredSeatCount };
    } finally {
      this.isRunning = false;
    }
  }
}
