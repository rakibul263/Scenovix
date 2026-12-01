import { Module } from '@nestjs/common';

import { AuthModule } from '../auth/auth.module';
import { BookingsModule } from '../bookings/bookings.module';
import { BranchAccessModule } from '../branch-access/branch-access.module';
import { InventoryModule } from '../inventory/inventory.module';
import { PaymentProvidersModule } from '../payment-providers/payment-providers.module';
import { PaymentsModule } from '../payments/payments.module';
import { SessionsModule } from '../sessions/sessions.module';
import { TicketsModule } from '../tickets/tickets.module';
import { UsersModule } from '../users/users.module';
import { PosAccessService } from './pos-access.service';
import { PosRealtimeService } from './pos-realtime.service';
import { PosReceiptsController } from './pos-receipts.controller';
import { PosReceiptsService } from './pos-receipts.service';
import { PosReportsController } from './pos-reports.controller';
import { PosReportsService } from './pos-reports.service';
import { PosSalesController } from './pos-sales.controller';
import { PosSalesService } from './pos-sales.service';
import { PosShiftsController } from './pos-shifts.controller';
import { PosShiftsService } from './pos-shifts.service';
import { PosTerminalsController } from './pos-terminals.controller';
import { PosTerminalsService } from './pos-terminals.service';

@Module({
  imports: [
    AuthModule,
    SessionsModule,
    UsersModule,
    BranchAccessModule,
    InventoryModule,
    PaymentProvidersModule,
    BookingsModule,
    PaymentsModule,
    TicketsModule,
  ],
  controllers: [
    PosTerminalsController,
    PosShiftsController,
    PosSalesController,
    PosReceiptsController,
    PosReportsController,
  ],
  providers: [
    PosAccessService,
    PosRealtimeService,
    PosTerminalsService,
    PosShiftsService,
    PosSalesService,
    PosReceiptsService,
    PosReportsService,
  ],
  exports: [
    PosAccessService,
    PosRealtimeService,
    PosTerminalsService,
    PosShiftsService,
    PosSalesService,
    PosReceiptsService,
    PosReportsService,
  ],
})
export class PosModule {}
