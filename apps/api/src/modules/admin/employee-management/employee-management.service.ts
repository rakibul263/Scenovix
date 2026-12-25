import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  and,
  asc,
  auditLogs,
  branchEmployees,
  branches,
  count,
  desc,
  employeeInvitationTokens,
  eq,
  gt,
  ilike,
  inArray,
  isNull,
  ne,
  or,
  refreshTokens,
  roles,
  sql,
  userCredentials,
  userProfiles,
  userRoles,
  users,
  userSessions,
} from '@scenovix/database';
import {
  type AdminAuditLogDto,
  type AdminEmployeeDetailDto,
  type AdminEmployeeSummaryDto,
  type BranchStatusValue,
  EMPLOYEE_ROLE_CODES,
  type EmployeeStatusValue,
  type PaginatedResponse,
  RoleCode,
  type UserStatusValue,
} from '@scenovix/shared';

import { DatabaseService } from '../../../database/database.service';
import { AuditService } from '../../audit/audit.service';
import { PasswordService } from '../../auth/password.service';
import { MailService } from '../../notifications/mail.service';
import { RealtimeRoomBuilder } from '../../realtime/realtime.constants';
import { RealtimeConnectionRegistry } from '../../realtime/realtime-connection-registry.service';
import { RealtimeEventPublisher } from '../../realtime/realtime-event-publisher.service';
import { generateOpaqueToken, hashOpaqueToken } from '../../sessions/sessions.service';
import {
  CreateEmployeeDto,
  ListEmployeesQueryDto,
  ResetEmployeePasswordDto,
  UpdateEmployeeBranchAssignmentsDto,
  UpdateEmployeeDto,
  UpdateEmployeeRolesDto,
  UpdateEmployeeStatusDto,
} from './dto/employee-management.dto';

const INVITATION_TTL_HOURS = 72;

function splitFullName(fullName: string): { firstName: string; lastName: string } {
  const parts = fullName.trim().split(/\s+/);
  const firstName = parts[0] ?? 'Employee';
  const lastName = parts.slice(1).join(' ') || '-';
  return { firstName, lastName };
}

function buildDisplayFullName(
  firstName: string | null | undefined,
  lastName: string | null | undefined,
  displayName: string | null | undefined,
  fallback: string | null,
): string {
  if (displayName?.trim()) {
    return displayName.trim();
  }
  const combined = `${firstName ?? ''} ${lastName === '-' ? '' : (lastName ?? '')}`.trim();
  return combined || fallback || 'Staff Member';
}

@Injectable()
export class EmployeeManagementService {
  constructor(
    private readonly databaseService: DatabaseService,
    private readonly auditService: AuditService,
    private readonly passwordService: PasswordService,
    private readonly mailService: MailService,
    private readonly realtimePublisher: RealtimeEventPublisher,
    private readonly connectionRegistry: RealtimeConnectionRegistry,
  ) {}

  async listEmployees(
    query: ListEmployeesQueryDto,
  ): Promise<PaginatedResponse<AdminEmployeeSummaryDto>> {
    const db = this.databaseService.getClient();
    const page = query.page ?? 1;
    const limit = query.limit ?? 10;
    const offset = (page - 1) * limit;

    // Identify staff user IDs (assigned to a branch OR holds an employee role)
    const staffUserIdRows = await db
      .selectDistinct({ userId: branchEmployees.userId })
      .from(branchEmployees);

    const roleStaffRows = await db
      .selectDistinct({ userId: userRoles.userId })
      .from(userRoles)
      .innerJoin(roles, eq(roles.id, userRoles.roleId))
      .where(inArray(roles.code, [...EMPLOYEE_ROLE_CODES]));

    const candidateUserIds = Array.from(
      new Set([
        ...staffUserIdRows.map((row) => row.userId),
        ...roleStaffRows.map((row) => row.userId),
      ]),
    );

    if (candidateUserIds.length === 0) {
      return {
        items: [],
        meta: {
          page,
          limit,
          totalItems: 0,
          totalPages: 0,
        },
      };
    }

    const conditions = [inArray(users.id, candidateUserIds)];

    if (query.status) {
      conditions.push(eq(users.status, query.status));
    }

    if (query.branchId) {
      const branchStaffRows = await db
        .selectDistinct({ userId: branchEmployees.userId })
        .from(branchEmployees)
        .where(eq(branchEmployees.branchId, query.branchId));

      const branchUserIds = branchStaffRows.map((r) => r.userId);
      if (branchUserIds.length === 0) {
        return {
          items: [],
          meta: { page, limit, totalItems: 0, totalPages: 0 },
        };
      }
      conditions.push(inArray(users.id, branchUserIds));
    }

    if (query.roleCode) {
      const matchingRoleUsers = await db
        .selectDistinct({ userId: userRoles.userId })
        .from(userRoles)
        .innerJoin(roles, eq(roles.id, userRoles.roleId))
        .where(eq(roles.code, query.roleCode));

      const roleUserIds = matchingRoleUsers.map((r) => r.userId);
      if (roleUserIds.length === 0) {
        return {
          items: [],
          meta: { page, limit, totalItems: 0, totalPages: 0 },
        };
      }
      conditions.push(inArray(users.id, roleUserIds));
    }

    if (query.search?.trim()) {
      const term = `%${query.search.trim()}%`;
      const codeMatches = await db
        .selectDistinct({ userId: branchEmployees.userId })
        .from(branchEmployees)
        .where(ilike(branchEmployees.employeeCode, term));

      const codeUserIds = codeMatches.map((m) => m.userId);
      const searchConds = [
        ilike(users.email, term),
        ilike(userProfiles.firstName, term),
        ilike(userProfiles.lastName, term),
        ilike(userProfiles.displayName, term),
      ];
      if (codeUserIds.length > 0) {
        searchConds.push(inArray(users.id, codeUserIds));
      }
      conditions.push(or(...searchConds)!);
    }

    const whereClause = and(...conditions);

    const [totalRow] = await db
      .select({ total: count() })
      .from(users)
      .leftJoin(userProfiles, eq(userProfiles.userId, users.id))
      .where(whereClause);

    const totalItems = Number(totalRow?.total ?? 0);

    const orderColumn =
      query.sortBy === 'email'
        ? users.email
        : query.sortBy === 'status'
          ? users.status
          : query.sortBy === 'fullName'
            ? userProfiles.firstName
            : users.createdAt;
    const orderDirection = query.sortOrder === 'asc' ? asc(orderColumn) : desc(orderColumn);

    const rows = await db
      .select({
        id: users.id,
        email: users.email,
        phone: users.phone,
        status: users.status,
        lastLoginAt: users.lastLoginAt,
        createdAt: users.createdAt,
        firstName: userProfiles.firstName,
        lastName: userProfiles.lastName,
        displayName: userProfiles.displayName,
      })
      .from(users)
      .leftJoin(userProfiles, eq(userProfiles.userId, users.id))
      .where(whereClause)
      .orderBy(orderDirection)
      .limit(limit)
      .offset(offset);

    const userIds = rows.map((row) => row.id);
    if (userIds.length === 0) {
      return {
        items: [],
        meta: {
          page,
          limit,
          totalItems,
          totalPages: totalItems === 0 ? 0 : Math.ceil(totalItems / limit),
        },
      };
    }

    const [assignmentRows, roleRows] = await Promise.all([
      db
        .select({
          userId: branchEmployees.userId,
          branchId: branches.id,
          branchCode: branches.code,
          branchName: branches.name,
          branchStatus: branches.status,
          employeeCode: branchEmployees.employeeCode,
          jobTitle: branchEmployees.jobTitle,
          employeeStatus: branchEmployees.employeeStatus,
          assignedAt: branchEmployees.assignedAt,
        })
        .from(branchEmployees)
        .innerJoin(branches, eq(branches.id, branchEmployees.branchId))
        .where(inArray(branchEmployees.userId, userIds)),
      db
        .select({
          userId: userRoles.userId,
          roleCode: roles.code,
        })
        .from(userRoles)
        .innerJoin(roles, eq(roles.id, userRoles.roleId))
        .where(inArray(userRoles.userId, userIds)),
    ]);

    const assignmentsByUser = new Map<string, AdminEmployeeSummaryDto['branches']>();
    for (const row of assignmentRows) {
      const list = assignmentsByUser.get(row.userId) ?? [];
      list.push({
        branchId: row.branchId,
        branchCode: row.branchCode,
        branchName: row.branchName,
        branchStatus: row.branchStatus as BranchStatusValue,
        employeeCode: row.employeeCode,
        jobTitle: row.jobTitle,
        employeeStatus: row.employeeStatus as EmployeeStatusValue,
        assignedAt: row.assignedAt.toISOString(),
      });
      assignmentsByUser.set(row.userId, list);
    }

    const rolesByUser = new Map<string, Set<RoleCode>>();
    for (const row of roleRows) {
      const set = rolesByUser.get(row.userId) ?? new Set<RoleCode>();
      set.add(row.roleCode as RoleCode);
      rolesByUser.set(row.userId, set);
    }

    const items: AdminEmployeeSummaryDto[] = rows.map((row) => ({
      id: row.id,
      firstName: row.firstName ?? '',
      lastName: row.lastName ?? '',
      fullName: buildDisplayFullName(row.firstName, row.lastName, row.displayName, row.email),
      email: row.email,
      phone: row.phone,
      status: row.status as UserStatusValue,
      roles: Array.from(rolesByUser.get(row.id) ?? []),
      branches: assignmentsByUser.get(row.id) ?? [],
      lastLoginAt: row.lastLoginAt?.toISOString() ?? null,
      createdAt: row.createdAt.toISOString(),
    }));

    return {
      items,
      meta: {
        page,
        limit,
        totalItems,
        totalPages: totalItems === 0 ? 0 : Math.ceil(totalItems / limit),
      },
    };
  }

  async createEmployee(
    dto: CreateEmployeeDto,
    actorUserId: string,
    context?: { ipAddress?: string; userAgent?: string },
  ): Promise<AdminEmployeeDetailDto> {
    if (!EMPLOYEE_ROLE_CODES.includes(dto.roleCode)) {
      throw new ForbiddenException(
        'Only branch employee roles may be assigned when creating staff.',
      );
    }

    const db = this.databaseService.getClient();
    const normalizedEmail = dto.email.trim().toLowerCase();
    const normalizedPhone = dto.phone?.trim() || null;
    const normalizedCode = dto.employeeCode.trim().toUpperCase();

    const [branchRow] = await db
      .select({ id: branches.id, name: branches.name, status: branches.status })
      .from(branches)
      .where(eq(branches.id, dto.branchId))
      .limit(1);

    if (!branchRow) {
      throw new NotFoundException('Selected branch was not found.');
    }
    if (branchRow.status === 'ARCHIVED') {
      throw new BadRequestException('Cannot assign a new employee to an archived branch.');
    }

    const [existingEmail] = await db
      .select({ id: users.id })
      .from(users)
      .where(sql`lower(${users.email}) = ${normalizedEmail}`)
      .limit(1);
    if (existingEmail) {
      throw new ConflictException('An account with this email already exists.');
    }

    if (normalizedPhone) {
      const [existingPhone] = await db
        .select({ id: users.id })
        .from(users)
        .where(eq(users.phone, normalizedPhone))
        .limit(1);
      if (existingPhone) {
        throw new ConflictException('An account with this phone number already exists.');
      }
    }

    const [existingCode] = await db
      .select({ id: branchEmployees.id })
      .from(branchEmployees)
      .where(
        and(
          eq(branchEmployees.branchId, dto.branchId),
          eq(branchEmployees.employeeCode, normalizedCode),
        ),
      )
      .limit(1);
    if (existingCode) {
      throw new ConflictException(
        `Employee ID "${normalizedCode}" already exists in branch ${branchRow.name}.`,
      );
    }

    const [roleRow] = await db
      .select({ id: roles.id, code: roles.code })
      .from(roles)
      .where(eq(roles.code, dto.roleCode))
      .limit(1);
    if (!roleRow) {
      throw new NotFoundException(`Role ${dto.roleCode} is not configured.`);
    }

    const rawInviteToken = generateOpaqueToken(48);
    const inviteTokenHash = hashOpaqueToken(rawInviteToken);
    const inviteExpiresAt = new Date(Date.now() + INVITATION_TTL_HOURS * 60 * 60 * 1000);
    const nameParts = splitFullName(dto.fullName);
    const initialStatus = dto.accountStatus ?? 'PENDING_VERIFICATION';

    const createdUserId = await db.transaction(async (tx) => {
      const [insertedUser] = await tx
        .insert(users)
        .values({
          email: normalizedEmail,
          phone: normalizedPhone,
          status: initialStatus,
        })
        .returning({ id: users.id });

      const userId = insertedUser!.id;

      await tx.insert(userProfiles).values({
        userId,
        firstName: nameParts.firstName,
        lastName: nameParts.lastName,
        displayName: dto.fullName.trim(),
      });

      await tx.insert(branchEmployees).values({
        userId,
        branchId: dto.branchId,
        employeeCode: normalizedCode,
        jobTitle: dto.jobTitle?.trim() || null,
        employeeStatus: 'ACTIVE',
      });

      await tx.insert(userRoles).values({
        userId,
        roleId: roleRow.id,
        branchId: dto.branchId,
        assignedBy: actorUserId,
      });

      await tx.insert(employeeInvitationTokens).values({
        userId,
        branchId: dto.branchId,
        email: normalizedEmail,
        tokenHash: inviteTokenHash,
        invitedBy: actorUserId,
        expiresAt: inviteExpiresAt,
      });

      return userId;
    });

    await this.mailService.sendEmployeeInvitation({
      toEmail: normalizedEmail,
      fullName: dto.fullName.trim(),
      branchName: branchRow.name,
      expiresAt: inviteExpiresAt,
    });

    await this.auditService.record({
      actorUserId,
      branchId: dto.branchId,
      action: 'ADMIN_EMPLOYEE_CREATED',
      resourceType: 'employee',
      resourceId: createdUserId,
      afterState: {
        email: normalizedEmail,
        employeeCode: normalizedCode,
        branchId: dto.branchId,
        roleCode: dto.roleCode,
        status: initialStatus,
      },
      ipAddress: context?.ipAddress,
      userAgent: context?.userAgent,
    });

    const created = await this.getEmployeeById(createdUserId);
    this.realtimePublisher.publishImmediate({
      eventType: 'employee.created',
      aggregateType: 'EMPLOYEE',
      aggregateId: createdUserId,
      branchId: dto.branchId,
      targetRooms: [RealtimeRoomBuilder.adminGlobal(), RealtimeRoomBuilder.branch(dto.branchId)],
      payload: {
        employeeId: createdUserId,
        branchId: dto.branchId,
        roleCode: dto.roleCode,
        status: created.status,
      },
    });
    return created;
  }

  async getEmployeeById(employeeId: string): Promise<AdminEmployeeDetailDto> {
    const db = this.databaseService.getClient();

    const [userRow] = await db
      .select({
        id: users.id,
        email: users.email,
        phone: users.phone,
        status: users.status,
        emailVerifiedAt: users.emailVerifiedAt,
        lastLoginAt: users.lastLoginAt,
        deactivatedAt: users.deactivatedAt,
        createdAt: users.createdAt,
        updatedAt: users.updatedAt,
        firstName: userProfiles.firstName,
        lastName: userProfiles.lastName,
        displayName: userProfiles.displayName,
      })
      .from(users)
      .leftJoin(userProfiles, eq(userProfiles.userId, users.id))
      .where(eq(users.id, employeeId))
      .limit(1);

    if (!userRow) {
      throw new NotFoundException('Employee was not found.');
    }

    const [assignmentRows, roleRows, inviteRows, activityRows] = await Promise.all([
      db
        .select({
          branchId: branches.id,
          branchCode: branches.code,
          branchName: branches.name,
          branchStatus: branches.status,
          employeeCode: branchEmployees.employeeCode,
          jobTitle: branchEmployees.jobTitle,
          employeeStatus: branchEmployees.employeeStatus,
          assignedAt: branchEmployees.assignedAt,
        })
        .from(branchEmployees)
        .innerJoin(branches, eq(branches.id, branchEmployees.branchId))
        .where(eq(branchEmployees.userId, employeeId))
        .orderBy(asc(branches.name)),
      db
        .select({
          code: roles.code,
        })
        .from(userRoles)
        .innerJoin(roles, eq(roles.id, userRoles.roleId))
        .where(eq(userRoles.userId, employeeId)),
      db
        .select({
          expiresAt: employeeInvitationTokens.expiresAt,
          createdAt: employeeInvitationTokens.createdAt,
        })
        .from(employeeInvitationTokens)
        .where(
          and(
            eq(employeeInvitationTokens.userId, employeeId),
            isNull(employeeInvitationTokens.consumedAt),
            gt(employeeInvitationTokens.expiresAt, new Date()),
          ),
        )
        .orderBy(desc(employeeInvitationTokens.createdAt))
        .limit(1),
      db
        .select({
          id: auditLogs.id,
          actorUserId: auditLogs.actorUserId,
          actorEmail: users.email,
          actorFirstName: userProfiles.firstName,
          actorLastName: userProfiles.lastName,
          actorDisplayName: userProfiles.displayName,
          branchId: auditLogs.branchId,
          branchName: branches.name,
          branchCode: branches.code,
          action: auditLogs.action,
          resourceType: auditLogs.resourceType,
          resourceId: auditLogs.resourceId,
          beforeState: auditLogs.beforeState,
          afterState: auditLogs.afterState,
          ipAddress: auditLogs.ipAddress,
          userAgent: auditLogs.userAgent,
          createdAt: auditLogs.createdAt,
        })
        .from(auditLogs)
        .leftJoin(users, eq(users.id, auditLogs.actorUserId))
        .leftJoin(userProfiles, eq(userProfiles.userId, auditLogs.actorUserId))
        .leftJoin(branches, eq(branches.id, auditLogs.branchId))
        .where(or(eq(auditLogs.resourceId, employeeId), eq(auditLogs.actorUserId, employeeId)))
        .orderBy(desc(auditLogs.createdAt))
        .limit(20),
    ]);

    const roleCodes = Array.from(new Set(roleRows.map((r) => r.code as RoleCode)));
    const isStaff =
      assignmentRows.length > 0 || roleCodes.some((code) => EMPLOYEE_ROLE_CODES.includes(code));

    if (!isStaff) {
      throw new NotFoundException('Employee record was not found.');
    }

    const recentActivities: AdminAuditLogDto[] = activityRows.map((row) => ({
      id: row.id,
      actorUserId: row.actorUserId,
      actorName: row.actorUserId
        ? buildDisplayFullName(
            row.actorFirstName,
            row.actorLastName,
            row.actorDisplayName,
            row.actorEmail,
          )
        : null,
      actorEmail: row.actorEmail,
      branchId: row.branchId,
      branchName: row.branchName,
      branchCode: row.branchCode,
      action: row.action,
      resourceType: row.resourceType,
      resourceId: row.resourceId,
      beforeState: (row.beforeState as Record<string, unknown> | null) ?? null,
      afterState: (row.afterState as Record<string, unknown> | null) ?? null,
      ipAddress: row.ipAddress,
      userAgent: row.userAgent,
      createdAt: row.createdAt.toISOString(),
    }));

    return {
      id: userRow.id,
      firstName: userRow.firstName ?? '',
      lastName: userRow.lastName ?? '',
      fullName: buildDisplayFullName(
        userRow.firstName,
        userRow.lastName,
        userRow.displayName,
        userRow.email,
      ),
      displayName: userRow.displayName,
      email: userRow.email,
      phone: userRow.phone,
      status: userRow.status as UserStatusValue,
      roles: roleCodes,
      branches: assignmentRows.map((row) => ({
        branchId: row.branchId,
        branchCode: row.branchCode,
        branchName: row.branchName,
        branchStatus: row.branchStatus as BranchStatusValue,
        employeeCode: row.employeeCode,
        jobTitle: row.jobTitle,
        employeeStatus: row.employeeStatus as EmployeeStatusValue,
        assignedAt: row.assignedAt.toISOString(),
      })),
      emailVerifiedAt: userRow.emailVerifiedAt?.toISOString() ?? null,
      lastLoginAt: userRow.lastLoginAt?.toISOString() ?? null,
      deactivatedAt: userRow.deactivatedAt?.toISOString() ?? null,
      createdAt: userRow.createdAt.toISOString(),
      updatedAt: userRow.updatedAt.toISOString(),
      recentActivities,
      pendingInvitation: inviteRows[0]
        ? {
            expiresAt: inviteRows[0].expiresAt.toISOString(),
            createdAt: inviteRows[0].createdAt.toISOString(),
          }
        : null,
    };
  }

  async updateEmployee(
    employeeId: string,
    dto: UpdateEmployeeDto,
    actorUserId: string,
    context?: { ipAddress?: string; userAgent?: string },
  ): Promise<AdminEmployeeDetailDto> {
    const existing = await this.getEmployeeById(employeeId);
    const db = this.databaseService.getClient();

    const normalizedPhone = dto.phone !== undefined ? dto.phone.trim() || null : existing.phone;

    if (normalizedPhone && normalizedPhone !== existing.phone) {
      const [phoneConflict] = await db
        .select({ id: users.id })
        .from(users)
        .where(and(eq(users.phone, normalizedPhone), ne(users.id, employeeId)))
        .limit(1);
      if (phoneConflict) {
        throw new ConflictException('Phone number is already used by another account.');
      }
    }

    await db.transaction(async (tx) => {
      if (dto.phone !== undefined) {
        await tx.update(users).set({ phone: normalizedPhone }).where(eq(users.id, employeeId));
      }

      if (dto.fullName !== undefined) {
        const parts = splitFullName(dto.fullName);
        await tx
          .update(userProfiles)
          .set({
            firstName: parts.firstName,
            lastName: parts.lastName,
            displayName: dto.fullName.trim(),
          })
          .where(eq(userProfiles.userId, employeeId));
      }

      if (dto.jobTitle !== undefined) {
        await tx
          .update(branchEmployees)
          .set({ jobTitle: dto.jobTitle.trim() || null })
          .where(eq(branchEmployees.userId, employeeId));
      }
    });

    await this.auditService.record({
      actorUserId,
      action: 'ADMIN_EMPLOYEE_UPDATED',
      resourceType: 'employee',
      resourceId: employeeId,
      beforeState: {
        fullName: existing.fullName,
        phone: existing.phone,
      },
      afterState: {
        fullName: dto.fullName ?? existing.fullName,
        phone: normalizedPhone,
        jobTitle: dto.jobTitle ?? null,
      },
      ipAddress: context?.ipAddress,
      userAgent: context?.userAgent,
    });

    const updated = await this.getEmployeeById(employeeId);
    const branchRooms = updated.branches.map((b) => RealtimeRoomBuilder.branch(b.branchId));
    this.realtimePublisher.publishImmediate({
      eventType: 'employee.updated',
      aggregateType: 'EMPLOYEE',
      aggregateId: employeeId,
      targetRooms: [RealtimeRoomBuilder.adminGlobal(), ...branchRooms],
      payload: {
        employeeId,
        fullName: updated.fullName,
        status: updated.status,
      },
    });
    return updated;
  }

  async updateEmployeeStatus(
    employeeId: string,
    dto: UpdateEmployeeStatusDto,
    actorUserId: string,
    context?: { ipAddress?: string; userAgent?: string },
  ): Promise<AdminEmployeeDetailDto> {
    if (employeeId === actorUserId && dto.status !== 'ACTIVE') {
      throw new ForbiddenException('You cannot deactivate or suspend your own account.');
    }

    const existing = await this.getEmployeeById(employeeId);
    if (existing.roles.includes(RoleCode.SuperAdmin)) {
      throw new ForbiddenException(
        'Super Admin accounts cannot be modified through employee management.',
      );
    }

    const db = this.databaseService.getClient();
    const now = new Date();
    const isDisabling = dto.status === 'INACTIVE' || dto.status === 'SUSPENDED';

    await db.transaction(async (tx) => {
      await tx
        .update(users)
        .set({
          status: dto.status,
          deactivatedAt: isDisabling ? now : null,
          ...(isDisabling ? { tokenVersion: sql`${users.tokenVersion} + 1` } : {}),
        })
        .where(eq(users.id, employeeId));

      await tx
        .update(branchEmployees)
        .set({
          employeeStatus: dto.status,
          terminatedAt: dto.status === 'INACTIVE' ? now : null,
        })
        .where(eq(branchEmployees.userId, employeeId));

      if (isDisabling) {
        await tx
          .update(userSessions)
          .set({
            revokedAt: now,
            revokedReason: dto.reason?.trim() || `ADMIN_EMPLOYEE_${dto.status}`,
          })
          .where(and(eq(userSessions.userId, employeeId), isNull(userSessions.revokedAt)));

        await tx
          .update(refreshTokens)
          .set({ revokedAt: now })
          .where(and(eq(refreshTokens.userId, employeeId), isNull(refreshTokens.revokedAt)));
      }
    });

    await this.auditService.record({
      actorUserId,
      action: 'ADMIN_EMPLOYEE_STATUS_UPDATED',
      resourceType: 'employee',
      resourceId: employeeId,
      beforeState: { status: existing.status },
      afterState: { status: dto.status, reason: dto.reason?.trim() || null },
      ipAddress: context?.ipAddress,
      userAgent: context?.userAgent,
    });

    const updated = await this.getEmployeeById(employeeId);
    const branchRooms = updated.branches.map((b) => RealtimeRoomBuilder.branch(b.branchId));

    if (isDisabling) {
      this.connectionRegistry.disconnectUser(
        employeeId,
        dto.reason?.trim() || `Account status changed to ${dto.status}.`,
      );
    }

    this.realtimePublisher.publishImmediate({
      eventType: isDisabling ? 'employee.deactivated' : 'employee.updated',
      aggregateType: 'EMPLOYEE',
      aggregateId: employeeId,
      targetRooms: [RealtimeRoomBuilder.adminGlobal(), ...branchRooms],
      payload: {
        employeeId,
        previousStatus: existing.status,
        status: dto.status,
        reason: dto.reason?.trim() || null,
      },
    });

    return updated;
  }

  async updateBranchAssignments(
    employeeId: string,
    dto: UpdateEmployeeBranchAssignmentsDto,
    actorUserId: string,
    context?: { ipAddress?: string; userAgent?: string },
  ): Promise<AdminEmployeeDetailDto> {
    const existing = await this.getEmployeeById(employeeId);
    if (existing.roles.includes(RoleCode.SuperAdmin)) {
      throw new ForbiddenException(
        'Super Admin accounts cannot be reassigned via branch assignments.',
      );
    }

    const db = this.databaseService.getClient();
    const requestedBranchIds = dto.assignments.map((a) => a.branchId);
    if (new Set(requestedBranchIds).size !== requestedBranchIds.length) {
      throw new BadRequestException('Duplicate branch assignments are not allowed.');
    }

    const branchRows = await db
      .select({ id: branches.id, name: branches.name, status: branches.status })
      .from(branches)
      .where(inArray(branches.id, requestedBranchIds));

    if (branchRows.length !== requestedBranchIds.length) {
      throw new NotFoundException('One or more selected branches do not exist.');
    }

    for (const branch of branchRows) {
      if (branch.status === 'ARCHIVED') {
        throw new BadRequestException(`Cannot assign employee to archived branch ${branch.name}.`);
      }
    }

    for (const assignment of dto.assignments) {
      const normalizedCode = assignment.employeeCode.trim().toUpperCase();
      const [conflict] = await db
        .select({ id: branchEmployees.id })
        .from(branchEmployees)
        .where(
          and(
            eq(branchEmployees.branchId, assignment.branchId),
            eq(branchEmployees.employeeCode, normalizedCode),
            ne(branchEmployees.userId, employeeId),
          ),
        )
        .limit(1);

      if (conflict) {
        throw new ConflictException(
          `Employee ID "${normalizedCode}" is already assigned to another user in that branch.`,
        );
      }
    }

    await db.transaction(async (tx) => {
      // Preserve current employee role IDs so newly assigned branches inherit an active role if absent
      const existingRoleRows = await tx
        .select({
          roleId: userRoles.roleId,
          roleCode: roles.code,
          branchId: userRoles.branchId,
        })
        .from(userRoles)
        .innerJoin(roles, eq(roles.id, userRoles.roleId))
        .where(eq(userRoles.userId, employeeId));

      const fallbackRoleId =
        existingRoleRows.find((r) => EMPLOYEE_ROLE_CODES.includes(r.roleCode as RoleCode))
          ?.roleId ?? null;

      await tx.delete(branchEmployees).where(eq(branchEmployees.userId, employeeId));

      await tx.insert(branchEmployees).values(
        dto.assignments.map((a) => ({
          userId: employeeId,
          branchId: a.branchId,
          employeeCode: a.employeeCode.trim().toUpperCase(),
          jobTitle: a.jobTitle?.trim() || null,
          employeeStatus: a.employeeStatus ?? 'ACTIVE',
        })),
      );

      // Remove branch-scoped employee roles for branches no longer assigned
      const assignedSet = new Set(requestedBranchIds);
      for (const existingRole of existingRoleRows) {
        if (existingRole.branchId && !assignedSet.has(existingRole.branchId)) {
          await tx
            .delete(userRoles)
            .where(
              and(
                eq(userRoles.userId, employeeId),
                eq(userRoles.branchId, existingRole.branchId),
                eq(userRoles.roleId, existingRole.roleId),
              ),
            );
        }
      }

      if (fallbackRoleId) {
        const currentBranchRoleBranchIds = new Set(
          existingRoleRows
            .filter((r) => r.branchId !== null && assignedSet.has(r.branchId))
            .map((r) => r.branchId!),
        );

        for (const branchId of requestedBranchIds) {
          if (!currentBranchRoleBranchIds.has(branchId)) {
            await tx.insert(userRoles).values({
              userId: employeeId,
              roleId: fallbackRoleId,
              branchId,
              assignedBy: actorUserId,
            });
          }
        }
      }
    });

    await this.auditService.record({
      actorUserId,
      action: 'ADMIN_EMPLOYEE_BRANCHES_UPDATED',
      resourceType: 'employee',
      resourceId: employeeId,
      beforeState: {
        branches: existing.branches.map((b) => ({
          branchId: b.branchId,
          employeeCode: b.employeeCode,
        })),
      },
      afterState: {
        branches: dto.assignments.map((a) => ({
          branchId: a.branchId,
          employeeCode: a.employeeCode.trim().toUpperCase(),
        })),
      },
      ipAddress: context?.ipAddress,
      userAgent: context?.userAgent,
    });

    const updated = await this.getEmployeeById(employeeId);
    const removedBranches = existing.branches
      .map((b) => b.branchId)
      .filter((id) => !requestedBranchIds.includes(id));

    if (removedBranches.length > 0) {
      // Force socket reconnect so revoked branch rooms are cleared immediately
      this.connectionRegistry.disconnectUser(
        employeeId,
        'Branch assignments were updated; please reconnect.',
      );
    }

    const branchRooms = Array.from(
      new Set([...existing.branches.map((b) => b.branchId), ...requestedBranchIds]),
    ).map((id) => RealtimeRoomBuilder.branch(id));

    this.realtimePublisher.publishImmediate({
      eventType: 'employee.updated',
      aggregateType: 'EMPLOYEE',
      aggregateId: employeeId,
      targetRooms: [RealtimeRoomBuilder.adminGlobal(), ...branchRooms],
      payload: {
        employeeId,
        branchIds: requestedBranchIds,
        removedBranchIds: removedBranches,
      },
    });

    return updated;
  }

  async updateEmployeeRoles(
    employeeId: string,
    dto: UpdateEmployeeRolesDto,
    actorUserId: string,
    context?: { ipAddress?: string; userAgent?: string },
  ): Promise<AdminEmployeeDetailDto> {
    const existing = await this.getEmployeeById(employeeId);
    if (existing.roles.includes(RoleCode.SuperAdmin)) {
      throw new ForbiddenException('Super Admin role assignments cannot be altered here.');
    }

    const uniqueCodes = Array.from(new Set(dto.roleCodes));
    for (const code of uniqueCodes) {
      if (code === RoleCode.SuperAdmin) {
        throw new ForbiddenException(
          'SUPER_ADMIN role cannot be assigned through employee management.',
        );
      }
      if (!EMPLOYEE_ROLE_CODES.includes(code as RoleCode)) {
        throw new BadRequestException(`Role "${code}" is not an allowed branch employee role.`);
      }
    }

    const isAssignedToBranch = existing.branches.some((b) => b.branchId === dto.branchId);
    if (!isAssignedToBranch) {
      throw new BadRequestException(
        'Employee must be assigned to the target branch before assigning roles.',
      );
    }

    const db = this.databaseService.getClient();
    const roleRows = await db
      .select({ id: roles.id, code: roles.code })
      .from(roles)
      .where(inArray(roles.code, uniqueCodes));

    if (roleRows.length !== uniqueCodes.length) {
      throw new NotFoundException('One or more selected roles were not found.');
    }

    await db.transaction(async (tx) => {
      await tx
        .delete(userRoles)
        .where(and(eq(userRoles.userId, employeeId), eq(userRoles.branchId, dto.branchId)));

      await tx.insert(userRoles).values(
        roleRows.map((role) => ({
          userId: employeeId,
          roleId: role.id,
          branchId: dto.branchId,
          assignedBy: actorUserId,
        })),
      );
    });

    await this.auditService.record({
      actorUserId,
      branchId: dto.branchId,
      action: 'ADMIN_EMPLOYEE_ROLES_UPDATED',
      resourceType: 'employee',
      resourceId: employeeId,
      beforeState: { roles: existing.roles },
      afterState: { branchId: dto.branchId, roles: uniqueCodes },
      ipAddress: context?.ipAddress,
      userAgent: context?.userAgent,
    });

    const updated = await this.getEmployeeById(employeeId);
    // Disconnect active sockets so updated roles take effect immediately on next connect
    this.connectionRegistry.disconnectUser(
      employeeId,
      'Employee roles were updated; please reconnect.',
    );

    this.realtimePublisher.publishImmediate({
      eventType: 'employee.updated',
      aggregateType: 'EMPLOYEE',
      aggregateId: employeeId,
      branchId: dto.branchId,
      targetRooms: [RealtimeRoomBuilder.adminGlobal(), RealtimeRoomBuilder.branch(dto.branchId)],
      payload: {
        employeeId,
        branchId: dto.branchId,
        roles: uniqueCodes,
      },
    });

    return updated;
  }

  async resetEmployeePassword(
    employeeId: string,
    dto: ResetEmployeePasswordDto,
    actorUserId: string,
    context?: { ipAddress?: string; userAgent?: string },
  ): Promise<{ employeeId: string; passwordUpdatedAt: string; sessionsRevoked: boolean }> {
    const existing = await this.getEmployeeById(employeeId);
    if (existing.roles.includes(RoleCode.SuperAdmin)) {
      throw new ForbiddenException(
        'Super Admin credentials cannot be modified through branch employee management.',
      );
    }

    const db = this.databaseService.getClient();
    const now = new Date();
    const passwordHash = await this.passwordService.hash(dto.newPassword);
    const shouldRevokeSessions = dto.revokeSessions !== false;

    await db.transaction(async (tx) => {
      await tx
        .insert(userCredentials)
        .values({
          userId: employeeId,
          passwordHash,
          passwordAlgorithm: 'argon2id',
          passwordUpdatedAt: now,
          failedLoginAttempts: 0,
          lockedUntil: null,
        })
        .onConflictDoUpdate({
          target: userCredentials.userId,
          set: {
            passwordHash,
            passwordAlgorithm: 'argon2id',
            passwordUpdatedAt: now,
            failedLoginAttempts: 0,
            lockedUntil: null,
          },
        });

      if (shouldRevokeSessions) {
        await tx
          .update(users)
          .set({ tokenVersion: sql`${users.tokenVersion} + 1` })
          .where(eq(users.id, employeeId));

        await tx
          .update(userSessions)
          .set({
            revokedAt: now,
            revokedReason: dto.reason?.trim() || 'ADMIN_PASSWORD_RESET',
          })
          .where(and(eq(userSessions.userId, employeeId), isNull(userSessions.revokedAt)));

        await tx
          .update(refreshTokens)
          .set({ revokedAt: now })
          .where(and(eq(refreshTokens.userId, employeeId), isNull(refreshTokens.revokedAt)));
      }
    });

    await this.auditService.record({
      actorUserId,
      branchId: existing.branches[0]?.branchId ?? null,
      action: 'ADMIN_EMPLOYEE_PASSWORD_RESET',
      resourceType: 'employee',
      resourceId: employeeId,
      afterState: {
        sessionsRevoked: shouldRevokeSessions,
        reason: dto.reason?.trim() || null,
      },
      ipAddress: context?.ipAddress,
      userAgent: context?.userAgent,
    });

    if (shouldRevokeSessions) {
      this.connectionRegistry.disconnectUser(
        employeeId,
        'Your branch password was updated by Super Admin; please sign in again.',
      );
    }

    return {
      employeeId,
      passwordUpdatedAt: now.toISOString(),
      sessionsRevoked: shouldRevokeSessions,
    };
  }
}
