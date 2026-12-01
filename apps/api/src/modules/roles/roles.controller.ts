import { Body, Controller, Delete, Get, Post, Req } from '@nestjs/common';
import { PermissionCode, RoleCode } from '@scenovix/shared';

import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Permissions } from '../../common/decorators/permissions.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import type {
  AuthenticatedUserContext,
  RequestWithAuth,
} from '../../common/interfaces/request-context.interface';
import { AssignRoleDto } from './dto/assign-role.dto';
import { RolesService } from './roles.service';

@Controller('roles')
export class RolesController {
  constructor(private readonly rolesService: RolesService) {}

  @Roles(RoleCode.SuperAdmin, RoleCode.BranchManager)
  @Permissions(PermissionCode.EmployeeView)
  @Get()
  async listRoles() {
    const data = await this.rolesService.listRoles();
    return {
      success: true,
      data,
    };
  }

  @Roles(RoleCode.SuperAdmin)
  @Permissions(PermissionCode.EmployeeAssignRole)
  @Post('assign')
  async assignRole(
    @Body() dto: AssignRoleDto,
    @CurrentUser() actor: AuthenticatedUserContext,
    @Req() req: RequestWithAuth,
  ) {
    const data = await this.rolesService.assignRole({
      userId: dto.userId,
      roleCode: dto.roleCode,
      branchId: dto.branchId,
      actorUserId: actor.id,
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });

    return {
      success: true,
      data,
    };
  }

  @Roles(RoleCode.SuperAdmin)
  @Permissions(PermissionCode.EmployeeAssignRole)
  @Delete('revoke')
  async revokeRole(
    @Body() dto: AssignRoleDto,
    @CurrentUser() actor: AuthenticatedUserContext,
    @Req() req: RequestWithAuth,
  ) {
    await this.rolesService.revokeRole({
      userId: dto.userId,
      roleCode: dto.roleCode,
      branchId: dto.branchId,
      actorUserId: actor.id,
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });

    return {
      success: true,
      message: 'Role revoked.',
    };
  }
}
