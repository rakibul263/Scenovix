import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  and,
  asc,
  count,
  eq,
  ilike,
  inArray,
  or,
  permissions,
  rolePermissions,
  roles,
  userRoles,
} from '@scenovix/database';
import {
  type AdminPermissionDto,
  type AdminRoleDetailDto,
  type AdminRoleSummaryDto,
  RoleCode,
} from '@scenovix/shared';

import { DatabaseService } from '../../../database/database.service';
import { AuditService } from '../../audit/audit.service';
import { ListPermissionsQueryDto, UpdateRolePermissionsDto } from './dto/role-management.dto';

@Injectable()
export class RoleManagementService {
  constructor(
    private readonly databaseService: DatabaseService,
    private readonly auditService: AuditService,
  ) {}

  async listRoles(): Promise<AdminRoleSummaryDto[]> {
    const db = this.databaseService.getClient();

    const [roleRows, permCountRows, assignedCountRows] = await Promise.all([
      db
        .select({
          id: roles.id,
          code: roles.code,
          name: roles.name,
          description: roles.description,
          isSystem: roles.isSystem,
          isBranchScoped: roles.isBranchScoped,
        })
        .from(roles)
        .orderBy(asc(roles.name)),
      db
        .select({
          roleId: rolePermissions.roleId,
          total: count(),
        })
        .from(rolePermissions)
        .groupBy(rolePermissions.roleId),
      db
        .select({
          roleId: userRoles.roleId,
          total: count(),
        })
        .from(userRoles)
        .groupBy(userRoles.roleId),
    ]);

    const permCounts = new Map(permCountRows.map((r) => [r.roleId, Number(r.total)]));
    const assignedCounts = new Map(assignedCountRows.map((r) => [r.roleId, Number(r.total)]));

    return roleRows.map((row) => ({
      id: row.id,
      code: row.code as RoleCode,
      name: row.name,
      description: row.description,
      isSystem: row.isSystem,
      isBranchScoped: row.isBranchScoped,
      assignedCount: assignedCounts.get(row.id) ?? 0,
      permissionCount: permCounts.get(row.id) ?? 0,
    }));
  }

  async getRoleById(roleId: string): Promise<AdminRoleDetailDto> {
    const db = this.databaseService.getClient();

    const [roleRow] = await db
      .select({
        id: roles.id,
        code: roles.code,
        name: roles.name,
        description: roles.description,
        isSystem: roles.isSystem,
        isBranchScoped: roles.isBranchScoped,
      })
      .from(roles)
      .where(eq(roles.id, roleId))
      .limit(1);

    if (!roleRow) {
      throw new NotFoundException('Role not found.');
    }

    const [permRows, [assignedRow]] = await Promise.all([
      db
        .select({
          id: permissions.id,
          code: permissions.code,
          resource: permissions.resource,
          action: permissions.action,
          description: permissions.description,
        })
        .from(rolePermissions)
        .innerJoin(permissions, eq(permissions.id, rolePermissions.permissionId))
        .where(eq(rolePermissions.roleId, roleId))
        .orderBy(asc(permissions.resource), asc(permissions.action)),
      db.select({ total: count() }).from(userRoles).where(eq(userRoles.roleId, roleId)),
    ]);

    return {
      id: roleRow.id,
      code: roleRow.code as RoleCode,
      name: roleRow.name,
      description: roleRow.description,
      isSystem: roleRow.isSystem,
      isBranchScoped: roleRow.isBranchScoped,
      assignedCount: Number(assignedRow?.total ?? 0),
      permissionCount: permRows.length,
      permissions: permRows,
    };
  }

  async listPermissions(query: ListPermissionsQueryDto): Promise<AdminPermissionDto[]> {
    const db = this.databaseService.getClient();
    const conditions = [];

    if (query.resource?.trim()) {
      conditions.push(eq(permissions.resource, query.resource.trim().toLowerCase()));
    }

    if (query.search?.trim()) {
      const term = `%${query.search.trim()}%`;
      conditions.push(
        or(
          ilike(permissions.code, term),
          ilike(permissions.resource, term),
          ilike(permissions.action, term),
          ilike(permissions.description, term),
        )!,
      );
    }

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    return db
      .select({
        id: permissions.id,
        code: permissions.code,
        resource: permissions.resource,
        action: permissions.action,
        description: permissions.description,
      })
      .from(permissions)
      .where(whereClause)
      .orderBy(asc(permissions.resource), asc(permissions.action));
  }

  async updateRolePermissions(
    roleId: string,
    dto: UpdateRolePermissionsDto,
    actor: { userId: string; permissions: string[] },
    context?: { ipAddress?: string; userAgent?: string },
  ): Promise<AdminRoleDetailDto> {
    const existing = await this.getRoleById(roleId);

    if (existing.code === RoleCode.SuperAdmin) {
      throw new ForbiddenException(
        'The SUPER_ADMIN role holds immutable system permissions and cannot be modified.',
      );
    }

    const uniquePermissionIds = Array.from(new Set(dto.permissionIds));
    if (uniquePermissionIds.length === 0) {
      throw new BadRequestException('At least one permission must remain assigned to the role.');
    }

    const db = this.databaseService.getClient();
    const targetPermissions = await db
      .select({
        id: permissions.id,
        code: permissions.code,
      })
      .from(permissions)
      .where(inArray(permissions.id, uniquePermissionIds));

    if (targetPermissions.length !== uniquePermissionIds.length) {
      throw new NotFoundException('One or more selected permissions do not exist.');
    }

    const actorPermissionSet = new Set(actor.permissions);
    for (const permission of targetPermissions) {
      if (!actorPermissionSet.has(permission.code)) {
        throw new ForbiddenException(
          `You cannot grant permission "${permission.code}" because your account does not hold it.`,
        );
      }
    }

    await db.transaction(async (tx) => {
      await tx.delete(rolePermissions).where(eq(rolePermissions.roleId, roleId));
      await tx.insert(rolePermissions).values(
        uniquePermissionIds.map((permissionId) => ({
          roleId,
          permissionId,
        })),
      );
    });

    await this.auditService.record({
      actorUserId: actor.userId,
      action: 'ADMIN_ROLE_PERMISSIONS_UPDATED',
      resourceType: 'role',
      resourceId: roleId,
      beforeState: {
        roleCode: existing.code,
        permissionCodes: existing.permissions.map((p) => p.code),
      },
      afterState: {
        roleCode: existing.code,
        permissionCodes: targetPermissions.map((p) => p.code),
      },
      ipAddress: context?.ipAddress,
      userAgent: context?.userAgent,
    });

    return this.getRoleById(roleId);
  }
}
