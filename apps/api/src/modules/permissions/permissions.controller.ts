import { Body, Controller, Get, Param, ParseUUIDPipe, Put, Req } from '@nestjs/common';
import { PermissionCode, RoleCode } from '@scenovix/shared';

import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Permissions } from '../../common/decorators/permissions.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import type {
  AuthenticatedUserContext,
  RequestWithAuth,
} from '../../common/interfaces/request-context.interface';
import { UpdateRolePermissionsDto } from './dto/update-role-permissions.dto';
import { PermissionsService } from './permissions.service';

@Controller('permissions')
export class PermissionsController {
  constructor(private readonly permissionsService: PermissionsService) {}

  @Roles(RoleCode.SuperAdmin, RoleCode.BranchManager)
  @Permissions(PermissionCode.SettingsView)
  @Get()
  async listPermissions() {
    const data = await this.permissionsService.listPermissions();
    return {
      success: true,
      data,
    };
  }

  @Roles(RoleCode.SuperAdmin)
  @Permissions(PermissionCode.SettingsManage)
  @Put('roles/:roleId')
  async updateRolePermissions(
    @Param('roleId', new ParseUUIDPipe()) roleId: string,
    @Body() dto: UpdateRolePermissionsDto,
    @CurrentUser() actor: AuthenticatedUserContext,
    @Req() req: RequestWithAuth,
  ) {
    const data = await this.permissionsService.replaceRolePermissions({
      roleId,
      permissionCodes: dto.permissionCodes,
      actorUserId: actor.id,
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });

    return {
      success: true,
      data,
    };
  }
}
