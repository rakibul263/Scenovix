import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import { MailService } from '../notifications/mail.service';
import { NotificationService } from '../notifications/notification.service';

@Injectable()
export class TicketNotificationService {
  private readonly logger = new Logger(TicketNotificationService.name);

  constructor(
    private readonly notificationService: NotificationService,
    private readonly mailService: MailService,
    private readonly configService: ConfigService,
  ) {}

  async notifyTicketLifecyclePostCommit(params: {
    type: 'TICKET_ISSUED' | 'TICKET_CANCELLED' | 'TICKET_REFUNDED';
    bookingId: string;
    bookingReference: string;
    customerId: string | null;
    branchName: string;
    movieTitle: string;
    ticketNumbers: string[];
    showtimeStart?: string | null;
    reason?: string | null;
  }): Promise<void> {
    if (!params.customerId || params.ticketNumbers.length === 0) {
      return;
    }

    const frontendUrl =
      this.configService.get<string>('app.frontendUrl') ?? 'http://localhost:3000';

    const titleMap: Record<typeof params.type, string> = {
      TICKET_ISSUED: `Digital tickets ready (${params.bookingReference})`,
      TICKET_CANCELLED: `Tickets cancelled (${params.bookingReference})`,
      TICKET_REFUNDED: `Tickets refunded & revoked (${params.bookingReference})`,
    };

    try {
      await this.notificationService.dispatchNotification({
        userId: params.customerId,
        category: 'TICKET',
        type: params.type,
        title: titleMap[params.type],
        message: `${params.movieTitle} at ${params.branchName} (${params.ticketNumbers.length} ticket(s)).`,
        relatedEntityType: 'BOOKING',
        relatedEntityId: params.bookingId,
        // Security: never store raw QR tokens/secrets inside notifications payload
        payload: {
          bookingId: params.bookingId,
          bookingReference: params.bookingReference,
          branchName: params.branchName,
          movieTitle: params.movieTitle,
          ticketCount: params.ticketNumbers.length,
          ticketNumbers: params.ticketNumbers,
          showtimeStart: params.showtimeStart ?? null,
          reason: params.reason ?? null,
          ticketPortalPath: `/account/bookings/${params.bookingId}`,
          ticketPortalUrl: `${frontendUrl.replace(/\/$/, '')}/account/bookings/${params.bookingId}`,
          emailTransportConfigured: this.mailService.isConfigured(),
        },
        idempotencyKey: `ticket-notif:${params.bookingId}:${params.type}`,
      });
    } catch (error) {
      this.logger.warn(
        `Ticket lifecycle notification write failed for ${params.bookingReference}: ${
          error instanceof Error ? error.message : 'unknown error'
        }`,
      );
    }
  }
}
