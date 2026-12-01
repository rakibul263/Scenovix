import { Controller, Get, Param, ParseUUIDPipe } from '@nestjs/common';
import { PermissionCode, RoleCode } from '@scenovix/shared';

import { CurrentBranch } from '../../common/decorators/current-branch.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Permissions } from '../../common/decorators/permissions.decorator';
import { RequireBranchAccess } from '../../common/decorators/require-branch-access.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import type { AuthenticatedUserContext } from '../../common/interfaces/request-context.interface';

@Controller('branches')
export class BranchAccessController {
  @Roles(
    RoleCode.SuperAdmin,
    RoleCode.BranchManager,
    RoleCode.BranchSupervisor,
    RoleCode.Cashier,
    RoleCode.TicketOperator,
  )
  @Permissions(PermissionCode.BranchView)
  @RequireBranchAccess({ source: 'params', param: 'branchId' })
  @Get(':branchId/access-context')
  getBranchAccessContext(
    @Param('branchId', new ParseUUIDPipe()) _branchIdParam: string,
    @CurrentBranch() branchId: string,
    @CurrentUser() user: AuthenticatedUserContext,
  ) {
    return {
      success: true,
      data: {
        branchId,
        userId: user.id,
        roles: user.roles,
        permissions: user.permissions,
      },
    };
  }
}
