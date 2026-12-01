import { Module } from '@nestjs/common';

import { BookingsModule } from '../bookings/bookings.module';
import { InventoryModule } from '../inventory/inventory.module';
import { PaymentProvidersModule } from '../payment-providers/payment-providers.module';
import { TicketsModule } from '../tickets/tickets.module';
import { AdminPaymentsController } from './admin-payments.controller';
import { BookingExpirationService } from './booking-expiration.service';
import { CustomerPaymentsController } from './customer-payments.controller';
import { PaymentService } from './payment.service';
import { PaymentStateMachineService } from './payment-state-machine.service';
import { PaymentWebhookController } from './payment-webhook.controller';

@Module({
  imports: [InventoryModule, PaymentProvidersModule, BookingsModule, TicketsModule],
  controllers: [CustomerPaymentsController, PaymentWebhookController, AdminPaymentsController],
  providers: [PaymentStateMachineService, PaymentService, BookingExpirationService],
  exports: [PaymentStateMachineService, PaymentService, BookingExpirationService],
})
export class PaymentsModule {}
