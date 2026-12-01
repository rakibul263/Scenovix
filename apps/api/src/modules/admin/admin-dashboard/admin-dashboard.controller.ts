import { Controller, Get } from '@nestjs/common';
import { PermissionCode, RoleCode } from '@scenovix/shared';

import { Permissions } from '../../../common/decorators/permissions.decorator';
import { Roles } from '../../../common/decorators/roles.decorator';
import { AdminDashboardService } from './admin-dashboard.service';

@Roles(RoleCode.SuperAdmin)
@Controller('admin/dashboard')
export class AdminDashboardController {
  constructor(private readonly dashboardService: AdminDashboardService) {}

  @Permissions(PermissionCode.ReportView)
  @Get('overview')
  async getOverview() {
    const data = await this.dashboardService.getOverview();
    return {
      success: true,
      data,
    };
  }

  @Permissions(PermissionCode.ReportView)
  @Get('branch-performance')
  async getBranchPerformance() {
    const data = await this.dashboardService.getBranchPerformance();
    return {
      success: true,
      data,
    };
  }
}
