import { Controller, Get, Header, Query, Req, StreamableFile } from '@nestjs/common';
import { PermissionCode, RoleCode } from '@scenovix/shared';

import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Permissions } from '../../common/decorators/permissions.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import type {
  AuthenticatedUserContext,
  RequestWithAuth,
} from '../../common/interfaces/request-context.interface';
import { PosAccessService } from '../pos/pos-access.service';
import { AnalyticsService } from './analytics.service';
import { AnalyticsExportService } from './analytics-export.service';
import { AnalyticsExportDto, AnalyticsFilterDto } from './dto/analytics-query.dto';

@Roles(RoleCode.SuperAdmin, RoleCode.BranchManager, RoleCode.BranchSupervisor)
@Controller('pos')
export class PosAnalyticsController {
  constructor(
    private readonly analyticsService: AnalyticsService,
    private readonly exportService: AnalyticsExportService,
    private readonly posAccessService: PosAccessService,
  ) {}

  private async buildBranchContext(actor: AuthenticatedUserContext, query: AnalyticsFilterDto) {
    const branch = await this.posAccessService.resolveEmployeeBranchContext(actor, query.branchId);
    return {
      scope: 'BRANCH' as const,
      branchId: branch.branchId,
      branchName: branch.branchName,
      branchTimezone: branch.branchTimezone,
      query: {
        ...query,
        branchId: branch.branchId,
      },
    };
  }

  @Permissions(PermissionCode.AnalyticsViewBranch)
  @Get('analytics/overview')
  async getOverview(
    @CurrentUser() actor: AuthenticatedUserContext,
    @Query() query: AnalyticsFilterDto,
  ) {
    const ctx = await this.buildBranchContext(actor, query);
    const data = await this.analyticsService.getOverviewAnalytics(ctx);
    return { success: true, data };
  }

  @Permissions(PermissionCode.AnalyticsViewBranch, PermissionCode.AnalyticsViewRevenue)
  @Get('analytics/revenue')
  async getRevenue(
    @CurrentUser() actor: AuthenticatedUserContext,
    @Query() query: AnalyticsFilterDto,
  ) {
    const ctx = await this.buildBranchContext(actor, query);
    const data = await this.analyticsService.getRevenueAnalytics(ctx);
    return { success: true, data };
  }

  @Permissions(PermissionCode.AnalyticsViewBranch)
  @Get('analytics/movies')
  async getMovies(
    @CurrentUser() actor: AuthenticatedUserContext,
    @Query() query: AnalyticsFilterDto,
  ) {
    const ctx = await this.buildBranchContext(actor, query);
    const data = await this.analyticsService.getMoviePerformance(ctx);
    return { success: true, data };
  }

  @Permissions(PermissionCode.AnalyticsViewBranch)
  @Get('analytics/showtimes')
  async getShowtimes(
    @CurrentUser() actor: AuthenticatedUserContext,
    @Query() query: AnalyticsFilterDto,
  ) {
    const ctx = await this.buildBranchContext(actor, query);
    const data = await this.analyticsService.getShowtimeOccupancy(ctx);
    return { success: true, data };
  }

  @Permissions(PermissionCode.AnalyticsViewBranch)
  @Get('analytics/bookings')
  async getBookings(
    @CurrentUser() actor: AuthenticatedUserContext,
    @Query() query: AnalyticsFilterDto,
  ) {
    const ctx = await this.buildBranchContext(actor, query);
    const data = await this.analyticsService.getBookingFunnelAnalytics(ctx);
    return { success: true, data };
  }

  @Permissions(PermissionCode.AnalyticsViewBranch, PermissionCode.AnalyticsViewPayments)
  @Get('analytics/payments')
  async getPayments(
    @CurrentUser() actor: AuthenticatedUserContext,
    @Query() query: AnalyticsFilterDto,
  ) {
    const ctx = await this.buildBranchContext(actor, query);
    const data = await this.analyticsService.getPaymentAnalytics(ctx);
    return { success: true, data };
  }

  @Permissions(PermissionCode.AnalyticsViewBranch, PermissionCode.AnalyticsViewRefunds)
  @Get('analytics/refunds')
  async getRefunds(
    @CurrentUser() actor: AuthenticatedUserContext,
    @Query() query: AnalyticsFilterDto,
  ) {
    const ctx = await this.buildBranchContext(actor, query);
    const data = await this.analyticsService.getRefundAnalytics(ctx);
    return { success: true, data };
  }

  @Permissions(PermissionCode.AnalyticsViewBranch, PermissionCode.AnalyticsViewCashiers)
  @Get('analytics/cashiers')
  async getCashiers(
    @CurrentUser() actor: AuthenticatedUserContext,
    @Query() query: AnalyticsFilterDto,
  ) {
    const ctx = await this.buildBranchContext(actor, query);
    const data = await this.analyticsService.getCashierPerformance(ctx);
    return { success: true, data };
  }

  @Permissions(PermissionCode.AnalyticsViewBranch, PermissionCode.AnalyticsViewCheckins)
  @Get('analytics/checkins')
  async getCheckins(
    @CurrentUser() actor: AuthenticatedUserContext,
    @Query() query: AnalyticsFilterDto,
  ) {
    const ctx = await this.buildBranchContext(actor, query);
    const data = await this.analyticsService.getCheckInAnalytics(ctx);
    return { success: true, data };
  }

  @Permissions(PermissionCode.ReportsExportBranch)
  @Get('analytics/export')
  @Header('Cache-Control', 'no-store')
  async exportReport(
    @CurrentUser() actor: AuthenticatedUserContext,
    @Query() query: AnalyticsExportDto,
    @Req() req: RequestWithAuth,
  ): Promise<StreamableFile> {
    const ctx = await this.buildBranchContext(actor, query);
    const exported = await this.exportService.exportReport({
      actor,
      dataset: query.dataset ?? 'overview',
      format: query.format ?? 'csv',
      ctx,
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });

    return new StreamableFile(exported.buffer, {
      type: exported.mimeType,
      disposition: `attachment; filename="${exported.filename}"`,
    });
  }
}
