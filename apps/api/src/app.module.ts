import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';

import { AuthenticationGuard } from './common/guards/authentication.guard';
import { BranchAccessGuard } from './common/guards/branch-access.guard';
import { PermissionsGuard } from './common/guards/permissions.guard';
import { RateLimitGuard } from './common/guards/rate-limit.guard';
import { RolesGuard } from './common/guards/roles.guard';
import { appConfig } from './config/app.config';
import { authConfig } from './config/auth.config';
import { validateBackendEnv } from './config/env.validation';
import { paymentConfig } from './config/payment.config';
import { DatabaseModule } from './database/database.module';
import { AdminModule } from './modules/admin/admin.module';
import { AnalyticsModule } from './modules/analytics/analytics.module';
import { AuditModule } from './modules/audit/audit.module';
import { AuthModule } from './modules/auth/auth.module';
import { BookingsModule } from './modules/bookings/bookings.module';
import { BranchAccessModule } from './modules/branch-access/branch-access.module';
import { CatalogueCacheModule } from './modules/catalogue-cache/catalogue-cache.module';
import { CustomerAccountModule } from './modules/customer-account/customer-account.module';
import { HealthModule } from './modules/health/health.module';
import { InventoryModule } from './modules/inventory/inventory.module';
import { NotificationsModule } from './modules/notifications/notifications.module';
import { PaymentProvidersModule } from './modules/payment-providers/payment-providers.module';
import { PaymentsModule } from './modules/payments/payments.module';
import { PermissionsModule } from './modules/permissions/permissions.module';
import { PosModule } from './modules/pos/pos.module';
import { PublicCatalogueModule } from './modules/public-catalogue/public-catalogue.module';
import { RealtimeModule } from './modules/realtime/realtime.module';
import { RealtimeCoreModule } from './modules/realtime/realtime-core.module';
import { RolesModule } from './modules/roles/roles.module';
import { SessionsModule } from './modules/sessions/sessions.module';
import { TicketsModule } from './modules/tickets/tickets.module';
import { UsersModule } from './modules/users/users.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      cache: true,
      expandVariables: true,
      envFilePath: ['.env.local', '.env', '../../.env.local', '../../.env'],
      load: [appConfig, authConfig, paymentConfig],
      validate: validateBackendEnv,
    }),
    DatabaseModule,
    RealtimeCoreModule,
    CatalogueCacheModule,
    NotificationsModule,
    AuditModule,
    UsersModule,
    SessionsModule,
    RolesModule,
    PermissionsModule,
    BranchAccessModule,
    AuthModule,
    CustomerAccountModule,
    InventoryModule,
    PaymentProvidersModule,
    BookingsModule,
    PaymentsModule,
    TicketsModule,
    PosModule,
    RealtimeModule,
    AnalyticsModule,
    AdminModule,
    PublicCatalogueModule,
    HealthModule,
  ],
  providers: [
    {
      provide: APP_GUARD,
      useClass: RateLimitGuard,
    },
    {
      provide: APP_GUARD,
      useClass: AuthenticationGuard,
    },
    {
      provide: APP_GUARD,
      useClass: RolesGuard,
    },
    {
      provide: APP_GUARD,
      useClass: PermissionsGuard,
    },
    {
      provide: APP_GUARD,
      useClass: BranchAccessGuard,
    },
  ],
})
export class AppModule {}
