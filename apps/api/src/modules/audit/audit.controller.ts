import { Controller, Get, ParseIntPipe, ParseUUIDPipe, Query } from '@nestjs/common';
import { PermissionCode, RoleCode } from '@scenovix/shared';

import { Permissions } from '../../common/decorators/permissions.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { AuditService } from './audit.service';

@Controller('audit')
export class AuditController {
  constructor(private readonly auditService: AuditService) {}

  @Roles(RoleCode.SuperAdmin)
  @Permissions(PermissionCode.ReportView)
  @Get('logs')
  async getLogs(
    @Query('limit', new ParseIntPipe({ optional: true })) limit?: number,
    @Query('branchId', new ParseUUIDPipe({ optional: true })) branchId?: string,
  ) {
    const logs = await this.auditService.listRecent(limit ?? 50, branchId);
    return {
      success: true,
      data: logs,
    };
  }
}
