import { Injectable, Logger } from '@nestjs/common';

import { MailService } from '../notifications/mail.service';
import { NotificationService } from '../notifications/notification.service';

export type BookingNotificationEventType =
  | 'BOOKING_CREATED'
  | 'PAYMENT_INITIATED'
  | 'PAYMENT_PENDING'
  | 'PAYMENT_SUCCEEDED'
  | 'PAYMENT_FAILED'
  | 'BOOKING_EXPIRED'
  | 'BOOKING_CANCELLED'
  | 'REFUND_INITIATED'
  | 'REFUND_COMPLETED'
  | 'LATE_PAYMENT_CONFLICT';

@Injectable()
export class BookingNotificationService {
  private readonly logger = new Logger(BookingNotificationService.name);

  constructor(
    private readonly notificationService: NotificationService,
    private readonly mailService: MailService,
  ) {}

  /**
   * Records durable in-app notification + pushes real-time notification update after commit.
   * Never throws back into financial verification flows.
   */
  async notifyPostCommit(params: {
    userId: string | null | undefined;
    type: BookingNotificationEventType;
    title: string;
    bookingId: string;
    bookingReference: string;
    payload?: Record<string, unknown>;
  }): Promise<void> {
    if (!params.userId) {
      return;
    }

    try {
      const category =
        params.type.startsWith('PAYMENT') ||
        params.type.startsWith('REFUND') ||
        params.type === 'LATE_PAYMENT_CONFLICT'
          ? 'PAYMENT'
          : 'BOOKING';

      await this.notificationService.dispatchNotification({
        userId: params.userId,
        category,
        type: params.type,
        title: params.title,
        message: params.title,
        relatedEntityType: 'BOOKING',
        relatedEntityId: params.bookingId,
        payload: {
          bookingId: params.bookingId,
          bookingReference: params.bookingReference,
          ...(params.payload ?? {}),
          emailTransportConfigured: this.mailService.isConfigured(),
        },
        idempotencyKey: `booking-notif:${params.bookingId}:${params.type}:${
          (params.payload?.paymentStatus as string | undefined) ?? ''
        }:${(params.payload?.refundStatus as string | undefined) ?? ''}`,
      });
    } catch (error) {
      this.logger.warn(
        `Notification persistence failed for ${params.bookingReference} (${params.type}): ${
          error instanceof Error ? error.message : 'unknown'
        }`,
      );
    }
  }
}
