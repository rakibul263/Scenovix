import { Module } from '@nestjs/common';

import { InventoryModule } from '../inventory/inventory.module';
import { PaymentProvidersModule } from '../payment-providers/payment-providers.module';
import { TicketsModule } from '../tickets/tickets.module';
import { BookingNotificationService } from './booking-notification.service';
import { BookingPricingService } from './booking-pricing.service';
import { BookingStateMachineService } from './booking-state-machine.service';
import { BookingsService } from './bookings.service';
import { CustomerBookingsController } from './customer-bookings.controller';

@Module({
  imports: [InventoryModule, PaymentProvidersModule, TicketsModule],
  controllers: [CustomerBookingsController],
  providers: [
    BookingStateMachineService,
    BookingPricingService,
    BookingNotificationService,
    BookingsService,
  ],
  exports: [
    BookingStateMachineService,
    BookingPricingService,
    BookingNotificationService,
    BookingsService,
  ],
})
export class BookingsModule {}
