import { Controller, Get, Query, Res } from '@nestjs/common';
import { PermissionCode, RoleCode } from '@scenovix/shared';
import type { Response } from 'express';

import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Permissions } from '../../common/decorators/permissions.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import type { AuthenticatedUserContext } from '../../common/interfaces/request-context.interface';
import { PosReportsQueryDto } from './dto/pos.dto';
import { PosReportsService } from './pos-reports.service';

@Roles(RoleCode.SuperAdmin, RoleCode.BranchManager, RoleCode.BranchSupervisor)
@Controller('pos/reports')
export class PosReportsController {
  constructor(private readonly reportsService: PosReportsService) {}

  @Permissions(PermissionCode.PosReportsView)
  @Get()
  async getReports(
    @Query() query: PosReportsQueryDto,
    @CurrentUser() actor: AuthenticatedUserContext,
  ) {
    const data = await this.reportsService.getBranchReports(actor, query);
    return {
      success: true,
      data,
    };
  }

  @Permissions(PermissionCode.PosReportsView)
  @Get('export')
  async exportCsv(
    @Query() query: PosReportsQueryDto,
    @CurrentUser() actor: AuthenticatedUserContext,
    @Res() res: Response,
  ) {
    const { filename, csv } = await this.reportsService.exportBranchReportCsv(actor, query);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.status(200).send(csv);
  }
}
