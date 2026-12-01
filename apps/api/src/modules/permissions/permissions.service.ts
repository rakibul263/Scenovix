import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { eq, inArray, permissions, rolePermissions, roles } from '@scenovix/database';

import { DatabaseService } from '../../database/database.service';
import { AuditService } from '../audit/audit.service';

@Injectable()
export class PermissionsService {
  constructor(
    private readonly databaseService: DatabaseService,
    private readonly auditService: AuditService,
  ) {}

  async listPermissions() {
    const db = this.databaseService.getClient();
    return db.select().from(permissions);
  }

  async replaceRolePermissions(input: {
    roleId: string;
    permissionCodes: string[];
    actorUserId: string;
    ipAddress?: string;
    userAgent?: string;
  }) {
    const db = this.databaseService.getClient();

    const [role] = await db.select().from(roles).where(eq(roles.id, input.roleId)).limit(1);
    if (!role) {
      throw new NotFoundException('Role not found.');
    }

    const permRows =
      input.permissionCodes.length > 0
        ? await db
            .select()
            .from(permissions)
            .where(inArray(permissions.code, input.permissionCodes))
        : [];

    if (permRows.length !== input.permissionCodes.length) {
      throw new BadRequestException('One or more permission codes are invalid.');
    }

    const previousRows = await db
      .select({ code: permissions.code })
      .from(rolePermissions)
      .innerJoin(permissions, eq(permissions.id, rolePermissions.permissionId))
      .where(eq(rolePermissions.roleId, input.roleId));

    await db.transaction(async (tx) => {
      await tx.delete(rolePermissions).where(eq(rolePermissions.roleId, input.roleId));

      if (permRows.length > 0) {
        await tx.insert(rolePermissions).values(
          permRows.map((p) => ({
            roleId: input.roleId,
            permissionId: p.id,
          })),
        );
      }
    });

    await this.auditService.record({
      actorUserId: input.actorUserId,
      action: 'ROLE_PERMISSIONS_UPDATED',
      resourceType: 'role',
      resourceId: input.roleId,
      beforeState: { permissions: previousRows.map((r) => r.code) },
      afterState: { permissions: input.permissionCodes },
      ipAddress: input.ipAddress,
      userAgent: input.userAgent,
    });

    return {
      roleId: input.roleId,
      permissionCodes: input.permissionCodes,
    };
  }
}
