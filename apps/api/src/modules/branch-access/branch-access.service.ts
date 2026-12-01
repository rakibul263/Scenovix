import { Injectable } from '@nestjs/common';
import { and, branchEmployees, branches, eq, roles, userRoles } from '@scenovix/database';
import { RoleCode } from '@scenovix/shared';

import { DatabaseService } from '../../database/database.service';
import type { DbExecutor } from '../inventory/inventory-initialization.service';

@Injectable()
export class BranchAccessService {
  constructor(private readonly databaseService: DatabaseService) {}

  /**
   * Authoritatively verifies from PostgreSQL whether the user holds active
   * branch assignment and/or Super Admin privileges for the requested branch.
   */
  async verifyUserBranchAccess(
    userId: string,
    branchId: string,
    executor?: DbExecutor,
  ): Promise<boolean> {
    const db = executor ?? this.databaseService.getClient();

    const [branch] = await db
      .select({ id: branches.id, status: branches.status })
      .from(branches)
      .where(eq(branches.id, branchId))
      .limit(1);

    if (!branch || branch.status !== 'ACTIVE') {
      return false;
    }

    const assignedRoles = await db
      .select({
        roleCode: roles.code,
        branchId: userRoles.branchId,
      })
      .from(userRoles)
      .innerJoin(roles, eq(roles.id, userRoles.roleId))
      .where(eq(userRoles.userId, userId));

    if (assignedRoles.some((r) => r.roleCode === RoleCode.SuperAdmin)) {
      return true;
    }

    const hasBranchScopedRole = assignedRoles.some(
      (r) => r.branchId === branchId && r.roleCode !== RoleCode.Customer,
    );

    if (!hasBranchScopedRole) {
      return false;
    }

    const [employment] = await db
      .select({ id: branchEmployees.id })
      .from(branchEmployees)
      .where(
        and(
          eq(branchEmployees.userId, userId),
          eq(branchEmployees.branchId, branchId),
          eq(branchEmployees.employeeStatus, 'ACTIVE'),
        ),
      )
      .limit(1);

    return Boolean(employment);
  }
}
