import { Controller, Get, Header, Query, Req, StreamableFile } from '@nestjs/common';
import { PermissionCode, RoleCode } from '@scenovix/shared';

import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Permissions } from '../../common/decorators/permissions.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import type {
  AuthenticatedUserContext,
  RequestWithAuth,
} from '../../common/interfaces/request-context.interface';
import { AnalyticsService } from './analytics.service';
import { AnalyticsExportService } from './analytics-export.service';
import { AnalyticsExportDto, AnalyticsFilterDto } from './dto/analytics-query.dto';

@Roles(RoleCode.SuperAdmin)
@Controller('admin')
export class AdminAnalyticsController {
  constructor(
    private readonly analyticsService: AnalyticsService,
    private readonly exportService: AnalyticsExportService,
  ) {}

  private buildGlobalContext(query: AnalyticsFilterDto) {
    return {
      scope: 'GLOBAL' as const,
      branchId: query.branchId ?? null,
      branchName: null,
      branchTimezone: query.timezone ?? 'UTC',
      query,
    };
  }

  @Permissions(PermissionCode.AnalyticsViewGlobal)
  @Get('analytics/overview')
  async getOverview(@Query() query: AnalyticsFilterDto) {
    const data = await this.analyticsService.getOverviewAnalytics(this.buildGlobalContext(query));
    return { success: true, data };
  }

  @Permissions(PermissionCode.AnalyticsViewGlobal, PermissionCode.AnalyticsViewRevenue)
  @Get('analytics/revenue')
  async getRevenue(@Query() query: AnalyticsFilterDto) {
    const data = await this.analyticsService.getRevenueAnalytics(this.buildGlobalContext(query));
    return { success: true, data };
  }

  @Permissions(PermissionCode.AnalyticsViewGlobal)
  @Get('analytics/branches')
  async getBranches(@Query() query: AnalyticsFilterDto) {
    const data = await this.analyticsService.getBranchComparisons(this.buildGlobalContext(query));
    return { success: true, data };
  }

  @Permissions(PermissionCode.AnalyticsViewGlobal)
  @Get('analytics/movies')
  async getMovies(@Query() query: AnalyticsFilterDto) {
    const data = await this.analyticsService.getMoviePerformance(this.buildGlobalContext(query));
    return { success: true, data };
  }

  @Permissions(PermissionCode.AnalyticsViewGlobal)
  @Get('analytics/showtimes')
  async getShowtimes(@Query() query: AnalyticsFilterDto) {
    const data = await this.analyticsService.getShowtimeOccupancy(this.buildGlobalContext(query));
    return { success: true, data };
  }

  @Permissions(PermissionCode.AnalyticsViewGlobal)
  @Get('analytics/bookings')
  async getBookings(@Query() query: AnalyticsFilterDto) {
    const data = await this.analyticsService.getBookingFunnelAnalytics(
      this.buildGlobalContext(query),
    );
    return { success: true, data };
  }

  @Permissions(PermissionCode.AnalyticsViewGlobal, PermissionCode.AnalyticsViewPayments)
  @Get('analytics/payments')
  async getPayments(@Query() query: AnalyticsFilterDto) {
    const data = await this.analyticsService.getPaymentAnalytics(this.buildGlobalContext(query));
    return { success: true, data };
  }

  @Permissions(PermissionCode.AnalyticsViewGlobal, PermissionCode.AnalyticsViewRefunds)
  @Get('analytics/refunds')
  async getRefunds(@Query() query: AnalyticsFilterDto) {
    const data = await this.analyticsService.getRefundAnalytics(this.buildGlobalContext(query));
    return { success: true, data };
  }

  @Permissions(PermissionCode.AnalyticsViewGlobal, PermissionCode.AnalyticsViewCashiers)
  @Get('analytics/cashiers')
  async getCashiers(@Query() query: AnalyticsFilterDto) {
    const data = await this.analyticsService.getCashierPerformance(this.buildGlobalContext(query));
    return { success: true, data };
  }

  @Permissions(PermissionCode.AnalyticsViewGlobal, PermissionCode.AnalyticsViewCheckins)
  @Get('analytics/checkins')
  async getCheckins(@Query() query: AnalyticsFilterDto) {
    const data = await this.analyticsService.getCheckInAnalytics(this.buildGlobalContext(query));
    return { success: true, data };
  }

  @Permissions(PermissionCode.ReportsExportGlobal)
  @Get('reports/export')
  @Header('Cache-Control', 'no-store')
  async exportReport(
    @CurrentUser() actor: AuthenticatedUserContext,
    @Query() query: AnalyticsExportDto,
    @Req() req: RequestWithAuth,
  ): Promise<StreamableFile> {
    const exported = await this.exportService.exportReport({
      actor,
      dataset: query.dataset ?? 'overview',
      format: query.format ?? 'csv',
      ctx: this.buildGlobalContext(query),
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });

    return new StreamableFile(exported.buffer, {
      type: exported.mimeType,
      disposition: `attachment; filename="${exported.filename}"`,
    });
  }
}
