import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import {
  and,
  branchEmployees,
  branches,
  count,
  eq,
  inArray,
  isNull,
  or,
  permissions,
  refreshTokens,
  rolePermissions,
  roles,
  sql,
  userCredentials,
  userProfiles,
  userRoles,
  users,
  userSessions,
} from '@scenovix/database';
import { type AssignedBranchSummary, AuthPortal, RoleCode } from '@scenovix/shared';

import type { AuthenticatedUserContext } from '../../common/interfaces/request-context.interface';
import { DatabaseService } from '../../database/database.service';
import { AuditService } from '../audit/audit.service';

export interface LoginUserRecord {
  id: string;
  email: string | null;
  phone: string | null;
  status: string;
  tokenVersion: number;
  emailVerifiedAt: Date | null;
  passwordHash: string;
  passwordAlgorithm: string;
  failedLoginAttempts: number;
  lockedUntil: Date | null;
}

@Injectable()
export class UsersService {
  constructor(
    private readonly databaseService: DatabaseService,
    private readonly auditService: AuditService,
  ) {}

  async findLoginRecordByIdentifier(identifier: string): Promise<LoginUserRecord | null> {
    const db = this.databaseService.getClient();
    const normalized = identifier.trim().toLowerCase();

    const rows = await db
      .select({
        id: users.id,
        email: users.email,
        phone: users.phone,
        status: users.status,
        tokenVersion: users.tokenVersion,
        emailVerifiedAt: users.emailVerifiedAt,
        passwordHash: userCredentials.passwordHash,
        passwordAlgorithm: userCredentials.passwordAlgorithm,
        failedLoginAttempts: userCredentials.failedLoginAttempts,
        lockedUntil: userCredentials.lockedUntil,
      })
      .from(users)
      .innerJoin(userCredentials, eq(userCredentials.userId, users.id))
      .where(or(sql`lower(${users.email}) = ${normalized}`, eq(users.phone, identifier.trim())))
      .limit(1);

    return rows[0] ?? null;
  }

  async findAuthContextById(
    userId: string,
    sessionId = '',
    portal: AuthPortal = AuthPortal.Customer,
  ): Promise<AuthenticatedUserContext | null> {
    const db = this.databaseService.getClient();

    const [userRow] = await db
      .select({
        id: users.id,
        email: users.email,
        phone: users.phone,
        status: users.status,
        tokenVersion: users.tokenVersion,
        emailVerifiedAt: users.emailVerifiedAt,
        firstName: userProfiles.firstName,
        lastName: userProfiles.lastName,
        displayName: userProfiles.displayName,
      })
      .from(users)
      .leftJoin(userProfiles, eq(userProfiles.userId, users.id))
      .where(eq(users.id, userId))
      .limit(1);

    if (!userRow) {
      return null;
    }

    const assignedRoleRows = await db
      .select({
        roleId: roles.id,
        roleCode: roles.code,
      })
      .from(userRoles)
      .innerJoin(roles, eq(roles.id, userRoles.roleId))
      .where(eq(userRoles.userId, userId));

    const uniqueRoles = Array.from(new Set(assignedRoleRows.map((r) => r.roleCode as RoleCode)));
    const roleIds = Array.from(new Set(assignedRoleRows.map((r) => r.roleId)));

    let permissionCodes: string[] = [];
    if (roleIds.length > 0) {
      const permRows = await db
        .select({ code: permissions.code })
        .from(rolePermissions)
        .innerJoin(permissions, eq(permissions.id, rolePermissions.permissionId))
        .where(inArray(rolePermissions.roleId, roleIds));

      permissionCodes = Array.from(new Set(permRows.map((p) => p.code)));
    }

    const branchRows = await db
      .select({
        branchId: branches.id,
        branchCode: branches.code,
        branchName: branches.name,
        employeeCode: branchEmployees.employeeCode,
        employeeStatus: branchEmployees.employeeStatus,
      })
      .from(branchEmployees)
      .innerJoin(branches, eq(branches.id, branchEmployees.branchId))
      .where(and(eq(branchEmployees.userId, userId), eq(branchEmployees.employeeStatus, 'ACTIVE')));

    const assignedBranches: AssignedBranchSummary[] = branchRows.map((row) => ({
      branchId: row.branchId,
      branchCode: row.branchCode,
      branchName: row.branchName,
      employeeCode: row.employeeCode,
      employeeStatus: row.employeeStatus,
    }));

    return {
      id: userRow.id,
      email: userRow.email,
      phone: userRow.phone,
      status: userRow.status,
      tokenVersion: userRow.tokenVersion,
      firstName: userRow.firstName ?? '',
      lastName: userRow.lastName ?? '',
      displayName: userRow.displayName ?? null,
      emailVerifiedAt: userRow.emailVerifiedAt ?? null,
      roles: uniqueRoles,
      permissions: permissionCodes,
      assignedBranches,
      sessionId,
      portal,
    };
  }

  async deactivateUser(
    targetUserId: string,
    actorUserId: string,
    ipAddress?: string,
    userAgent?: string,
  ): Promise<{ id: string; status: string }> {
    const db = this.databaseService.getClient();

    const [target] = await db.select().from(users).where(eq(users.id, targetUserId)).limit(1);
    if (!target) {
      throw new NotFoundException('User not found.');
    }

    const targetRoles = await db
      .select({ code: roles.code })
      .from(userRoles)
      .innerJoin(roles, eq(roles.id, userRoles.roleId))
      .where(eq(userRoles.userId, targetUserId));

    const isTargetSuperAdmin = targetRoles.some((r) => r.code === RoleCode.SuperAdmin);
    if (isTargetSuperAdmin && target.status === 'ACTIVE') {
      const [superAdminRole] = await db
        .select({ id: roles.id })
        .from(roles)
        .where(eq(roles.code, RoleCode.SuperAdmin))
        .limit(1);

      if (superAdminRole) {
        const [activeCount] = await db
          .select({ total: count() })
          .from(userRoles)
          .innerJoin(users, eq(users.id, userRoles.userId))
          .where(and(eq(userRoles.roleId, superAdminRole.id), eq(users.status, 'ACTIVE')));

        if ((activeCount?.total ?? 0) <= 1) {
          throw new BadRequestException('Cannot deactivate the last active SUPER_ADMIN account.');
        }
      }
    }

    const now = new Date();
    await db.transaction(async (tx) => {
      await tx
        .update(users)
        .set({
          status: 'INACTIVE',
          deactivatedAt: now,
          tokenVersion: sql`${users.tokenVersion} + 1`,
        })
        .where(eq(users.id, targetUserId));

      await tx
        .update(userSessions)
        .set({
          revokedAt: now,
          revokedReason: 'ACCOUNT_DEACTIVATED',
        })
        .where(and(eq(userSessions.userId, targetUserId), isNull(userSessions.revokedAt)));

      await tx
        .update(refreshTokens)
        .set({ revokedAt: now })
        .where(and(eq(refreshTokens.userId, targetUserId), isNull(refreshTokens.revokedAt)));
    });

    await this.auditService.record({
      actorUserId,
      action: 'USER_DEACTIVATED',
      resourceType: 'user',
      resourceId: targetUserId,
      beforeState: { status: target.status },
      afterState: { status: 'INACTIVE' },
      ipAddress,
      userAgent,
    });

    return { id: targetUserId, status: 'INACTIVE' };
  }

  async restoreUser(
    targetUserId: string,
    actorUserId: string,
    ipAddress?: string,
    userAgent?: string,
  ): Promise<{ id: string; status: string }> {
    const db = this.databaseService.getClient();

    const [target] = await db.select().from(users).where(eq(users.id, targetUserId)).limit(1);
    if (!target) {
      throw new NotFoundException('User not found.');
    }

    await db
      .update(users)
      .set({
        status: 'ACTIVE',
        deactivatedAt: null,
      })
      .where(eq(users.id, targetUserId));

    await this.auditService.record({
      actorUserId,
      action: 'USER_RESTORED',
      resourceType: 'user',
      resourceId: targetUserId,
      beforeState: { status: target.status },
      afterState: { status: 'ACTIVE' },
      ipAddress,
      userAgent,
    });

    return { id: targetUserId, status: 'ACTIVE' };
  }
}
