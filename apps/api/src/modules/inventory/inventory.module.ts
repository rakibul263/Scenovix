import { Module } from '@nestjs/common';

import { AuthModule } from '../auth/auth.module';
import { BranchAccessModule } from '../branch-access/branch-access.module';
import { SessionsModule } from '../sessions/sessions.module';
import { UsersModule } from '../users/users.module';
import { AdminInventoryController } from './controllers/admin-inventory.controller';
import { CustomerHoldsController } from './controllers/customer-holds.controller';
import { PosInventoryController } from './controllers/pos-inventory.controller';
import { PublicShowtimeSeatsController } from './controllers/public-showtime-seats.controller';
import { HoldExpirationService } from './hold-expiration.service';
import { InventoryAuditService } from './inventory-audit.service';
import { InventoryIdempotencyService } from './inventory-idempotency.service';
import { InventoryInitializationService } from './inventory-initialization.service';
import { SeatAvailabilityService } from './seat-availability.service';
import { SeatHoldService } from './seat-hold.service';
import { SeatLockingService } from './seat-locking.service';
import { SeatRealtimeService } from './seat-realtime.service';
import { SeatStateMachineService } from './seat-state-machine.service';

@Module({
  imports: [AuthModule, SessionsModule, UsersModule, BranchAccessModule],
  controllers: [
    PublicShowtimeSeatsController,
    CustomerHoldsController,
    PosInventoryController,
    AdminInventoryController,
  ],
  providers: [
    SeatStateMachineService,
    InventoryAuditService,
    InventoryIdempotencyService,
    InventoryInitializationService,
    SeatAvailabilityService,
    SeatRealtimeService,
    SeatLockingService,
    SeatHoldService,
    HoldExpirationService,
  ],
  exports: [
    SeatStateMachineService,
    InventoryIdempotencyService,
    InventoryInitializationService,
    SeatAvailabilityService,
    SeatRealtimeService,
    SeatLockingService,
    SeatHoldService,
    HoldExpirationService,
  ],
})
export class InventoryModule {}
