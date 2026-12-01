import { Controller, Get, Query } from '@nestjs/common';
import { PermissionCode, RoleCode } from '@scenovix/shared';

import { Permissions } from '../../../common/decorators/permissions.decorator';
import { Roles } from '../../../common/decorators/roles.decorator';
import { AdminAuditService } from './admin-audit.service';
import { ListAuditLogsQueryDto } from './dto/admin-audit.dto';

@Roles(RoleCode.SuperAdmin)
@Controller('admin/audit-logs')
export class AdminAuditController {
  constructor(private readonly auditQueryService: AdminAuditService) {}

  @Permissions(PermissionCode.SettingsView)
  @Get()
  async listAuditLogs(@Query() query: ListAuditLogsQueryDto) {
    const data = await this.auditQueryService.listAuditLogs(query);
    return {
      success: true,
      data,
    };
  }
}
