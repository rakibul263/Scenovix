import { Global, Module } from '@nestjs/common';

import { MailService } from './mail.service';
import { NotificationService } from './notification.service';
import { NotificationDeliveryService } from './notification-delivery.service';
import { NotificationsController } from './notifications.controller';

@Global()
@Module({
  controllers: [NotificationsController],
  providers: [MailService, NotificationDeliveryService, NotificationService],
  exports: [MailService, NotificationDeliveryService, NotificationService],
})
export class NotificationsModule {}
