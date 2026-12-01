import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Req } from '@nestjs/common';
import { PermissionCode, RoleCode } from '@scenovix/shared';

import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import { Permissions } from '../../../common/decorators/permissions.decorator';
import { Roles } from '../../../common/decorators/roles.decorator';
import type {
  AuthenticatedUserContext,
  RequestWithAuth,
} from '../../../common/interfaces/request-context.interface';
import { UpdateRolePermissionsDto } from './dto/role-management.dto';
import { RoleManagementService } from './role-management.service';

@Roles(RoleCode.SuperAdmin)
@Controller('admin/roles')
export class RoleManagementController {
  constructor(private readonly roleService: RoleManagementService) {}

  @Permissions(PermissionCode.SettingsView)
  @Get()
  async listRoles() {
    const data = await this.roleService.listRoles();
    return {
      success: true,
      data,
    };
  }

  @Permissions(PermissionCode.SettingsView)
  @Get(':roleId')
  async getRole(@Param('roleId', new ParseUUIDPipe()) roleId: string) {
    const data = await this.roleService.getRoleById(roleId);
    return {
      success: true,
      data,
    };
  }

  @Permissions(PermissionCode.SettingsView)
  @Get(':roleId/permissions')
  async getRolePermissions(@Param('roleId', new ParseUUIDPipe()) roleId: string) {
    const role = await this.roleService.getRoleById(roleId);
    return {
      success: true,
      data: role.permissions,
    };
  }

  @Permissions(PermissionCode.SettingsManage)
  @Patch(':roleId/permissions')
  async updateRolePermissions(
    @Param('roleId', new ParseUUIDPipe()) roleId: string,
    @Body() dto: UpdateRolePermissionsDto,
    @CurrentUser() actor: AuthenticatedUserContext,
    @Req() req: RequestWithAuth,
  ) {
    const data = await this.roleService.updateRolePermissions(
      roleId,
      dto,
      {
        userId: actor.id,
        permissions: actor.permissions,
      },
      {
        ipAddress: req.ip,
        userAgent: req.get('user-agent'),
      },
    );
    return {
      success: true,
      data,
    };
  }
}
