import { Controller, Get, Query } from '@nestjs/common';
import { PermissionCode, RoleCode } from '@scenovix/shared';

import { Permissions } from '../../../common/decorators/permissions.decorator';
import { Roles } from '../../../common/decorators/roles.decorator';
import { ListPermissionsQueryDto } from './dto/role-management.dto';
import { RoleManagementService } from './role-management.service';

@Roles(RoleCode.SuperAdmin)
@Controller('admin/permissions')
export class PermissionManagementController {
  constructor(private readonly roleService: RoleManagementService) {}

  @Permissions(PermissionCode.SettingsView)
  @Get()
  async listPermissions(@Query() query: ListPermissionsQueryDto) {
    const data = await this.roleService.listPermissions(query);
    return {
      success: true,
      data,
    };
  }
}
