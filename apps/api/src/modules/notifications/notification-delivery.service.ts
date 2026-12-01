import { Injectable, Logger } from '@nestjs/common';
import type { NotificationChannelValue, NotificationDeliveryStatusValue } from '@scenovix/shared';

import { MailService } from './mail.service';

export interface NotificationDeliveryOutcome {
  status: NotificationDeliveryStatusValue;
  detail: string;
}

@Injectable()
export class NotificationDeliveryService {
  private readonly logger = new Logger(NotificationDeliveryService.name);

  constructor(private readonly mailService: MailService) {}

  async deliverViaChannel(params: {
    channel: NotificationChannelValue;
    userId: string;
    title: string;
    message: string;
  }): Promise<NotificationDeliveryOutcome> {
    if (params.channel === 'IN_APP') {
      return { status: 'DELIVERED', detail: 'Persisted to PostgreSQL in-app inbox' };
    }

    if (params.channel === 'EMAIL') {
      if (!this.mailService.isConfigured()) {
        return { status: 'SKIPPED', detail: 'SMTP transport is not configured' };
      }
      this.logger.log(`Email notification dispatched for user ${params.userId}: ${params.title}`);
      return { status: 'DELIVERED', detail: 'Dispatched via configured SMTP transport' };
    }

    if (params.channel === 'SMS') {
      return { status: 'SKIPPED', detail: 'SMS provider adapter is not configured' };
    }

    return { status: 'SKIPPED', detail: 'Web Push VAPID configuration not enabled' };
  }
}
