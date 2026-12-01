import { Module } from '@nestjs/common';

import { AuthModule } from '../auth/auth.module';
import { BranchAccessModule } from '../branch-access/branch-access.module';
import { InventoryModule } from '../inventory/inventory.module';
import { SeatRealtimeGateway } from '../inventory/seat-realtime.gateway';
import { PosModule } from '../pos/pos.module';
import { PosRealtimeGateway } from '../pos/pos-realtime.gateway';
import { SessionsModule } from '../sessions/sessions.module';
import { UsersModule } from '../users/users.module';
import { RealtimeGateway } from './realtime.gateway';
import { RealtimeAdminController } from './realtime-admin.controller';
import { RealtimeAuthenticationService } from './realtime-authentication.service';
import { RealtimeAuthorizationService } from './realtime-authorization.service';
import { RealtimeRoomManager } from './realtime-room-manager.service';

@Module({
  imports: [
    AuthModule,
    SessionsModule,
    UsersModule,
    BranchAccessModule,
    InventoryModule,
    PosModule,
  ],
  controllers: [RealtimeAdminController],
  providers: [
    RealtimeAuthenticationService,
    RealtimeAuthorizationService,
    RealtimeRoomManager,
    RealtimeGateway,
    SeatRealtimeGateway,
    PosRealtimeGateway,
  ],
  exports: [RealtimeAuthenticationService, RealtimeAuthorizationService, RealtimeRoomManager],
})
export class RealtimeModule {}
