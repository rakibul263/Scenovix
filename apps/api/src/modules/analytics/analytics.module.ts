import { Module } from '@nestjs/common';

import { AuditModule } from '../audit/audit.module';
import { PosModule } from '../pos/pos.module';
import { AdminAnalyticsController } from './admin-analytics.controller';
import { AnalyticsService } from './analytics.service';
import { AnalyticsExportService } from './analytics-export.service';
import { PosAnalyticsController } from './pos-analytics.controller';

@Module({
  imports: [AuditModule, PosModule],
  controllers: [AdminAnalyticsController, PosAnalyticsController],
  providers: [AnalyticsService, AnalyticsExportService],
  exports: [AnalyticsService, AnalyticsExportService],
})
export class AnalyticsModule {}
