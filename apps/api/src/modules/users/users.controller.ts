import { Controller, Param, ParseUUIDPipe, Post, Req } from '@nestjs/common';
import { PermissionCode, RoleCode } from '@scenovix/shared';

import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Permissions } from '../../common/decorators/permissions.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import type {
  AuthenticatedUserContext,
  RequestWithAuth,
} from '../../common/interfaces/request-context.interface';
import { UsersService } from './users.service';

@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Roles(RoleCode.SuperAdmin)
  @Permissions(PermissionCode.EmployeeDeactivate)
  @Post(':id/deactivate')
  async deactivateUser(
    @Param('id', new ParseUUIDPipe()) targetUserId: string,
    @CurrentUser() actor: AuthenticatedUserContext,
    @Req() req: RequestWithAuth,
  ) {
    const result = await this.usersService.deactivateUser(
      targetUserId,
      actor.id,
      req.ip,
      req.get('user-agent'),
    );
    return {
      success: true,
      data: result,
    };
  }

  @Roles(RoleCode.SuperAdmin)
  @Permissions(PermissionCode.EmployeeUpdate)
  @Post(':id/restore')
  async restoreUser(
    @Param('id', new ParseUUIDPipe()) targetUserId: string,
    @CurrentUser() actor: AuthenticatedUserContext,
    @Req() req: RequestWithAuth,
  ) {
    const result = await this.usersService.restoreUser(
      targetUserId,
      actor.id,
      req.ip,
      req.get('user-agent'),
    );
    return {
      success: true,
      data: result,
    };
  }
}
