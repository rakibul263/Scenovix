import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { and, branches, eq, isNull, roles, userRoles, users } from '@scenovix/database';
import { type RoleCode } from '@scenovix/shared';

import { DatabaseService } from '../../database/database.service';
import { AuditService } from '../audit/audit.service';

@Injectable()
export class RolesService {
  constructor(
    private readonly databaseService: DatabaseService,
    private readonly auditService: AuditService,
  ) {}

  async listRoles() {
    const db = this.databaseService.getClient();
    return db.select().from(roles);
  }

  async assignRole(input: {
    userId: string;
    roleCode: RoleCode;
    branchId?: string;
    actorUserId: string;
    ipAddress?: string;
    userAgent?: string;
  }) {
    const db = this.databaseService.getClient();

    const [user] = await db.select().from(users).where(eq(users.id, input.userId)).limit(1);
    if (!user) {
      throw new NotFoundException('Target user not found.');
    }

    const [role] = await db.select().from(roles).where(eq(roles.code, input.roleCode)).limit(1);
    if (!role) {
      throw new NotFoundException(`Role ${input.roleCode} not found.`);
    }

    if (role.isBranchScoped && !input.branchId) {
      throw new BadRequestException(`Role ${input.roleCode} requires a valid branchId.`);
    }

    if (!role.isBranchScoped && input.branchId) {
      throw new BadRequestException(`Global role ${input.roleCode} cannot be scoped to a branch.`);
    }

    if (input.branchId) {
      const [branch] = await db
        .select({ id: branches.id })
        .from(branches)
        .where(eq(branches.id, input.branchId))
        .limit(1);
      if (!branch) {
        throw new NotFoundException('Target branch not found.');
      }
    }

    const [assigned] = await db
      .insert(userRoles)
      .values({
        userId: input.userId,
        roleId: role.id,
        branchId: input.branchId ?? null,
        assignedBy: input.actorUserId,
      })
      .onConflictDoNothing()
      .returning();

    await this.auditService.record({
      actorUserId: input.actorUserId,
      branchId: input.branchId ?? null,
      action: 'ROLE_ASSIGNED',
      resourceType: 'user_role',
      resourceId: assigned?.id ?? `${input.userId}:${role.id}`,
      afterState: {
        userId: input.userId,
        roleCode: input.roleCode,
        branchId: input.branchId ?? null,
      },
      ipAddress: input.ipAddress,
      userAgent: input.userAgent,
    });

    return {
      userId: input.userId,
      roleCode: input.roleCode,
      branchId: input.branchId ?? null,
    };
  }

  async revokeRole(input: {
    userId: string;
    roleCode: RoleCode;
    branchId?: string;
    actorUserId: string;
    ipAddress?: string;
    userAgent?: string;
  }) {
    const db = this.databaseService.getClient();
    const [role] = await db.select().from(roles).where(eq(roles.code, input.roleCode)).limit(1);
    if (!role) {
      throw new NotFoundException(`Role ${input.roleCode} not found.`);
    }

    const condition = input.branchId
      ? and(
          eq(userRoles.userId, input.userId),
          eq(userRoles.roleId, role.id),
          eq(userRoles.branchId, input.branchId),
        )
      : and(
          eq(userRoles.userId, input.userId),
          eq(userRoles.roleId, role.id),
          isNull(userRoles.branchId),
        );

    await db.delete(userRoles).where(condition);

    await this.auditService.record({
      actorUserId: input.actorUserId,
      branchId: input.branchId ?? null,
      action: 'ROLE_REVOKED',
      resourceType: 'user_role',
      resourceId: `${input.userId}:${role.id}`,
      beforeState: {
        userId: input.userId,
        roleCode: input.roleCode,
        branchId: input.branchId ?? null,
      },
      ipAddress: input.ipAddress,
      userAgent: input.userAgent,
    });
  }
}
