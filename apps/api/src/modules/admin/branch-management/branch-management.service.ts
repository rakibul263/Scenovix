import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  and,
  asc,
  bookings,
  branchEmployees,
  branches,
  branchSettings,
  cinemas,
  count,
  desc,
  employeeInvitationTokens,
  eq,
  ilike,
  inArray,
  ne,
  or,
  roles,
  screens,
  showtimes,
  sql,
  userProfiles,
  userRoles,
  users,
} from '@scenovix/database';
import {
  type AdminBranchDetailDto,
  type AdminBranchSummaryDto,
  type BranchStatusValue,
  type PaginatedResponse,
  RoleCode,
  type UserStatusValue,
} from '@scenovix/shared';

import { DatabaseService } from '../../../database/database.service';
import { AuditService } from '../../audit/audit.service';
import { MailService } from '../../notifications/mail.service';
import { NotificationService } from '../../notifications/notification.service';
import { RealtimeRoomBuilder } from '../../realtime/realtime.constants';
import { RealtimeEventPublisher } from '../../realtime/realtime-event-publisher.service';
import { generateOpaqueToken, hashOpaqueToken } from '../../sessions/sessions.service';
import type {
  CreateBranchDto,
  ListBranchesQueryDto,
  UpdateBranchDto,
  UpdateBranchStatusDto,
} from './dto/branch-management.dto';

function normalizeTime(value: string): string {
  return value.length === 5 ? `${value}:00` : value;
}

function splitFullName(fullName: string): { firstName: string; lastName: string } {
  const parts = fullName.trim().split(/\s+/);
  const firstName = parts[0] ?? 'Manager';
  const lastName = parts.slice(1).join(' ') || '-';
  return { firstName, lastName };
}

@Injectable()
export class BranchManagementService {
  constructor(
    private readonly databaseService: DatabaseService,
    private readonly auditService: AuditService,
    private readonly mailService: MailService,
    private readonly realtimePublisher: RealtimeEventPublisher,
    private readonly notificationService: NotificationService,
  ) {}

  async listBranches(
    query: ListBranchesQueryDto,
  ): Promise<PaginatedResponse<AdminBranchSummaryDto>> {
    const db = this.databaseService.getClient();
    const page = query.page ?? 1;
    const limit = query.limit ?? 10;
    const offset = (page - 1) * limit;

    const conditions = [];
    if (query.status) {
      conditions.push(eq(branches.status, query.status));
    }
    if (query.city?.trim()) {
      conditions.push(ilike(branches.city, `%${query.city.trim()}%`));
    }
    if (query.search?.trim()) {
      const term = `%${query.search.trim()}%`;
      conditions.push(or(ilike(branches.name, term), ilike(branches.code, term)));
    }

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    const orderColumn =
      query.sortBy === 'name'
        ? branches.name
        : query.sortBy === 'code'
          ? branches.code
          : query.sortBy === 'city'
            ? branches.city
            : query.sortBy === 'status'
              ? branches.status
              : branches.createdAt;
    const orderExpr = query.sortOrder === 'asc' ? asc(orderColumn) : desc(orderColumn);

    const [totalRow] = await db.select({ total: count() }).from(branches).where(whereClause);
    const totalItems = Number(totalRow?.total ?? 0);

    const rows = await db
      .select()
      .from(branches)
      .where(whereClause)
      .orderBy(orderExpr)
      .limit(limit)
      .offset(offset);

    const branchIds = rows.map((r) => r.id);
    const managerIds = rows.map((r) => r.managerUserId).filter((id): id is string => Boolean(id));

    const [empCounts, screenCounts, managerRows] = await Promise.all([
      branchIds.length > 0
        ? db
            .select({ branchId: branchEmployees.branchId, total: count() })
            .from(branchEmployees)
            .where(inArray(branchEmployees.branchId, branchIds))
            .groupBy(branchEmployees.branchId)
        : Promise.resolve([]),
      branchIds.length > 0
        ? db
            .select({ branchId: screens.branchId, total: count() })
            .from(screens)
            .where(inArray(screens.branchId, branchIds))
            .groupBy(screens.branchId)
        : Promise.resolve([]),
      managerIds.length > 0
        ? db
            .select({
              id: users.id,
              email: users.email,
              firstName: userProfiles.firstName,
              lastName: userProfiles.lastName,
            })
            .from(users)
            .leftJoin(userProfiles, eq(userProfiles.userId, users.id))
            .where(inArray(users.id, managerIds))
        : Promise.resolve([]),
    ]);

    const empMap = new Map(empCounts.map((e) => [e.branchId, Number(e.total)]));
    const screenMap = new Map(screenCounts.map((s) => [s.branchId, Number(s.total)]));
    const managerMap = new Map(
      managerRows.map((m) => [
        m.id,
        {
          id: m.id,
          name: `${m.firstName ?? ''} ${m.lastName ?? ''}`.trim() || m.email || 'Manager',
          email: m.email,
        },
      ]),
    );

    return {
      items: rows.map((b) => ({
        id: b.id,
        name: b.name,
        code: b.code,
        slug: b.slug,
        address: b.address,
        city: b.city,
        country: b.country,
        phone: b.phone,
        email: b.email,
        timezone: b.timezone,
        currency: b.currency,
        status: b.status as BranchStatusValue,
        manager: b.managerUserId ? (managerMap.get(b.managerUserId) ?? null) : null,
        employeeCount: empMap.get(b.id) ?? 0,
        screenCount: screenMap.get(b.id) ?? 0,
        createdAt: b.createdAt.toISOString(),
        updatedAt: b.updatedAt.toISOString(),
      })),
      meta: {
        page,
        limit,
        totalItems,
        totalPages: Math.max(1, Math.ceil(totalItems / limit)),
      },
    };
  }

  async getBranchById(branchId: string): Promise<AdminBranchDetailDto> {
    const db = this.databaseService.getClient();

    const [branch] = await db.select().from(branches).where(eq(branches.id, branchId)).limit(1);
    if (!branch) {
      throw new NotFoundException('Branch not found.');
    }

    const [
      employeeRows,
      cinemaCountRow,
      screenCountRow,
      showtimeCountRow,
      bookingCountRow,
      managerRow,
    ] = await Promise.all([
      db
        .select({
          userId: users.id,
          employeeCode: branchEmployees.employeeCode,
          firstName: userProfiles.firstName,
          lastName: userProfiles.lastName,
          email: users.email,
          phone: users.phone,
          jobTitle: branchEmployees.jobTitle,
          employeeStatus: branchEmployees.employeeStatus,
          accountStatus: users.status,
          assignedAt: branchEmployees.assignedAt,
        })
        .from(branchEmployees)
        .innerJoin(users, eq(users.id, branchEmployees.userId))
        .leftJoin(userProfiles, eq(userProfiles.userId, users.id))
        .where(eq(branchEmployees.branchId, branchId)),
      db.select({ total: count() }).from(cinemas).where(eq(cinemas.branchId, branchId)),
      db.select({ total: count() }).from(screens).where(eq(screens.branchId, branchId)),
      db.select({ total: count() }).from(showtimes).where(eq(showtimes.branchId, branchId)),
      db.select({ total: count() }).from(bookings).where(eq(bookings.branchId, branchId)),
      branch.managerUserId
        ? db
            .select({
              id: users.id,
              email: users.email,
              firstName: userProfiles.firstName,
              lastName: userProfiles.lastName,
            })
            .from(users)
            .leftJoin(userProfiles, eq(userProfiles.userId, users.id))
            .where(eq(users.id, branch.managerUserId))
            .limit(1)
        : Promise.resolve([]),
    ]);

    const empUserIds = employeeRows.map((e) => e.userId);
    const empRoleRows =
      empUserIds.length > 0
        ? await db
            .select({
              userId: userRoles.userId,
              roleCode: roles.code,
            })
            .from(userRoles)
            .innerJoin(roles, eq(roles.id, userRoles.roleId))
            .where(inArray(userRoles.userId, empUserIds))
        : [];

    const manager = managerRow[0]
      ? {
          id: managerRow[0].id,
          name:
            `${managerRow[0].firstName ?? ''} ${managerRow[0].lastName ?? ''}`.trim() ||
            managerRow[0].email ||
            'Manager',
          email: managerRow[0].email,
        }
      : null;

    return {
      id: branch.id,
      name: branch.name,
      code: branch.code,
      slug: branch.slug,
      description: branch.description,
      logoUrl: branch.logoUrl,
      address: branch.address,
      area: branch.area,
      city: branch.city,
      stateDivision: branch.stateDivision,
      country: branch.country,
      postalCode: branch.postalCode,
      phone: branch.phone,
      alternativePhone: branch.alternativePhone,
      email: branch.email,
      website: branch.website,
      latitude: branch.latitude,
      longitude: branch.longitude,
      openingTime: branch.openingTime,
      closingTime: branch.closingTime,
      operatingDays: branch.operatingDays,
      timezone: branch.timezone,
      currency: branch.currency,
      status: branch.status as BranchStatusValue,
      archivedAt: branch.archivedAt ? branch.archivedAt.toISOString() : null,
      manager,
      employeeCount: employeeRows.length,
      cinemaCount: Number(cinemaCountRow[0]?.total ?? 0),
      screenCount: Number(screenCountRow[0]?.total ?? 0),
      showtimeCount: Number(showtimeCountRow[0]?.total ?? 0),
      bookingCount: Number(bookingCountRow[0]?.total ?? 0),
      employees: employeeRows.map((e) => ({
        userId: e.userId,
        employeeCode: e.employeeCode,
        fullName: `${e.firstName ?? ''} ${e.lastName ?? ''}`.trim() || e.email || 'Employee',
        email: e.email,
        phone: e.phone,
        jobTitle: e.jobTitle,
        employeeStatus: e.employeeStatus,
        accountStatus: e.accountStatus as UserStatusValue,
        roles: Array.from(
          new Set(
            empRoleRows.filter((r) => r.userId === e.userId).map((r) => r.roleCode as RoleCode),
          ),
        ),
        assignedAt: e.assignedAt.toISOString(),
      })),
      createdAt: branch.createdAt.toISOString(),
      updatedAt: branch.updatedAt.toISOString(),
    };
  }

  async createBranch(
    dto: CreateBranchDto,
    actorUserId: string,
    meta: { ipAddress?: string; userAgent?: string },
  ): Promise<AdminBranchDetailDto> {
    const db = this.databaseService.getClient();
    const normalizedCode = dto.code.trim().toUpperCase();
    const normalizedSlug = dto.slug.trim().toLowerCase();

    if (dto.managerUserId && dto.newManager) {
      throw new BadRequestException(
        'Provide either an existing managerUserId or newManager details, not both.',
      );
    }

    const [duplicateCode] = await db
      .select({ id: branches.id })
      .from(branches)
      .where(sql`upper(${branches.code}) = ${normalizedCode}`)
      .limit(1);
    if (duplicateCode) {
      throw new ConflictException(`Branch code "${normalizedCode}" already exists.`);
    }

    const [duplicateSlug] = await db
      .select({ id: branches.id })
      .from(branches)
      .where(sql`lower(${branches.slug}) = ${normalizedSlug}`)
      .limit(1);
    if (duplicateSlug) {
      throw new ConflictException(`Branch slug "${normalizedSlug}" already exists.`);
    }

    let existingManager: { id: string; status: string } | undefined;
    if (dto.managerUserId) {
      const [foundUser] = await db
        .select({ id: users.id, status: users.status })
        .from(users)
        .where(eq(users.id, dto.managerUserId))
        .limit(1);

      if (!foundUser || foundUser.status !== 'ACTIVE') {
        throw new BadRequestException('Selected branch manager must be an active user account.');
      }
      existingManager = foundUser;
    }

    let pendingManagerInvite: { email: string; fullName: string; expiresAt: Date } | undefined;

    const createdBranchId = await db.transaction(async (tx) => {
      const [createdBranch] = await tx
        .insert(branches)
        .values({
          name: dto.name.trim(),
          code: normalizedCode,
          slug: normalizedSlug,
          description: dto.description?.trim() || null,
          logoUrl: dto.logoUrl?.trim() || null,
          email: dto.email?.trim().toLowerCase() || null,
          phone: dto.phone?.trim() || null,
          alternativePhone: dto.alternativePhone?.trim() || null,
          website: dto.website?.trim() || null,
          country: dto.country.trim(),
          stateDivision: dto.stateDivision?.trim() || null,
          city: dto.city.trim(),
          area: dto.area?.trim() || null,
          address: dto.address.trim(),
          postalCode: dto.postalCode?.trim() || null,
          latitude: dto.latitude?.trim() || null,
          longitude: dto.longitude?.trim() || null,
          timezone: dto.timezone.trim(),
          currency: (dto.currency ?? 'USD').trim().toUpperCase(),
          openingTime: normalizeTime(dto.openingTime),
          closingTime: normalizeTime(dto.closingTime),
          operatingDays: dto.operatingDays,
          status: dto.status ?? 'ACTIVE',
          managerUserId: existingManager?.id ?? null,
        })
        .returning({ id: branches.id });

      const branchId = createdBranch!.id;

      await tx.insert(branchSettings).values({
        branchId,
      });

      const [managerRole] = await tx
        .select({ id: roles.id })
        .from(roles)
        .where(eq(roles.code, RoleCode.BranchManager))
        .limit(1);

      if (existingManager && managerRole) {
        await tx
          .insert(userRoles)
          .values({
            userId: existingManager.id,
            roleId: managerRole.id,
            branchId,
            assignedBy: actorUserId,
          })
          .onConflictDoNothing();

        await tx
          .insert(branchEmployees)
          .values({
            userId: existingManager.id,
            branchId,
            employeeCode: `MGR-${normalizedCode}`.slice(0, 32),
            jobTitle: 'Branch Manager',
            employeeStatus: 'ACTIVE',
          })
          .onConflictDoNothing();
      } else if (dto.newManager) {
        if (!managerRole) {
          throw new BadRequestException('BRANCH_MANAGER role is not configured.');
        }

        const managerEmail = dto.newManager.email.trim().toLowerCase();
        const [emailExists] = await tx
          .select({ id: users.id })
          .from(users)
          .where(sql`lower(${users.email}) = ${managerEmail}`)
          .limit(1);
        if (emailExists) {
          throw new ConflictException(`Email "${managerEmail}" is already registered.`);
        }

        const { firstName, lastName } = splitFullName(dto.newManager.fullName);
        const [newUser] = await tx
          .insert(users)
          .values({
            email: managerEmail,
            phone: dto.newManager.phone?.trim() || null,
            status: 'PENDING_VERIFICATION',
          })
          .returning({ id: users.id });

        await tx.insert(userProfiles).values({
          userId: newUser!.id,
          firstName,
          lastName,
          displayName: dto.newManager.fullName.trim(),
        });

        await tx.insert(userRoles).values({
          userId: newUser!.id,
          roleId: managerRole.id,
          branchId,
          assignedBy: actorUserId,
        });

        await tx.insert(branchEmployees).values({
          userId: newUser!.id,
          branchId,
          employeeCode: dto.newManager.employeeCode.trim().toUpperCase(),
          jobTitle: 'Branch Manager',
          employeeStatus: 'ACTIVE',
        });

        const rawInviteToken = generateOpaqueToken(32);
        const expiresAt = new Date(Date.now() + 48 * 60 * 60 * 1000);
        await tx.insert(employeeInvitationTokens).values({
          userId: newUser!.id,
          branchId,
          email: managerEmail,
          tokenHash: hashOpaqueToken(rawInviteToken),
          invitedBy: actorUserId,
          expiresAt,
        });

        await tx
          .update(branches)
          .set({ managerUserId: newUser!.id })
          .where(eq(branches.id, branchId));

        pendingManagerInvite = {
          email: managerEmail,
          fullName: dto.newManager.fullName.trim(),
          expiresAt,
        };
      }

      return branchId;
    });

    if (pendingManagerInvite) {
      await this.mailService.sendEmployeeInvitation({
        toEmail: pendingManagerInvite.email,
        fullName: pendingManagerInvite.fullName,
        branchName: dto.name.trim(),
        expiresAt: pendingManagerInvite.expiresAt,
      });
    }

    await this.auditService.record({
      actorUserId,
      branchId: createdBranchId,
      action: 'BRANCH_CREATED',
      resourceType: 'branch',
      resourceId: createdBranchId,
      afterState: {
        name: dto.name.trim(),
        code: normalizedCode,
        slug: normalizedSlug,
        city: dto.city.trim(),
        status: dto.status ?? 'ACTIVE',
      },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    const created = await this.getBranchById(createdBranchId);
    this.realtimePublisher.publishImmediate({
      eventType: 'branch.created',
      aggregateType: 'BRANCH',
      aggregateId: createdBranchId,
      branchId: createdBranchId,
      targetRooms: [RealtimeRoomBuilder.adminGlobal(), RealtimeRoomBuilder.branch(createdBranchId)],
      payload: {
        branchId: createdBranchId,
        code: created.code,
        name: created.name,
        status: created.status,
      },
    });
    return created;
  }

  async updateBranch(
    branchId: string,
    dto: UpdateBranchDto,
    actorUserId: string,
    meta: { ipAddress?: string; userAgent?: string },
  ): Promise<AdminBranchDetailDto> {
    const db = this.databaseService.getClient();

    const [existing] = await db.select().from(branches).where(eq(branches.id, branchId)).limit(1);
    if (!existing) {
      throw new NotFoundException('Branch not found.');
    }

    const nextCode = dto.code !== undefined ? dto.code.trim().toUpperCase() : undefined;
    const nextSlug = dto.slug !== undefined ? dto.slug.trim().toLowerCase() : undefined;

    if (nextCode && nextCode !== existing.code) {
      const [dup] = await db
        .select({ id: branches.id })
        .from(branches)
        .where(and(sql`upper(${branches.code}) = ${nextCode}`, ne(branches.id, branchId)))
        .limit(1);
      if (dup) {
        throw new ConflictException(`Branch code "${nextCode}" already exists.`);
      }
    }

    if (nextSlug && nextSlug !== existing.slug) {
      const [dup] = await db
        .select({ id: branches.id })
        .from(branches)
        .where(and(sql`lower(${branches.slug}) = ${nextSlug}`, ne(branches.id, branchId)))
        .limit(1);
      if (dup) {
        throw new ConflictException(`Branch slug "${nextSlug}" already exists.`);
      }
    }

    if (dto.managerUserId) {
      const [manager] = await db
        .select({ id: users.id, status: users.status })
        .from(users)
        .where(eq(users.id, dto.managerUserId))
        .limit(1);
      if (!manager || manager.status !== 'ACTIVE') {
        throw new BadRequestException('Selected branch manager must be an active user.');
      }
    }

    await db
      .update(branches)
      .set({
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(nextCode !== undefined ? { code: nextCode } : {}),
        ...(nextSlug !== undefined ? { slug: nextSlug } : {}),
        ...(dto.description !== undefined ? { description: dto.description.trim() || null } : {}),
        ...(dto.logoUrl !== undefined ? { logoUrl: dto.logoUrl.trim() || null } : {}),
        ...(dto.email !== undefined ? { email: dto.email.trim().toLowerCase() || null } : {}),
        ...(dto.phone !== undefined ? { phone: dto.phone.trim() || null } : {}),
        ...(dto.alternativePhone !== undefined
          ? { alternativePhone: dto.alternativePhone.trim() || null }
          : {}),
        ...(dto.website !== undefined ? { website: dto.website.trim() || null } : {}),
        ...(dto.country !== undefined ? { country: dto.country.trim() } : {}),
        ...(dto.stateDivision !== undefined
          ? { stateDivision: dto.stateDivision.trim() || null }
          : {}),
        ...(dto.city !== undefined ? { city: dto.city.trim() } : {}),
        ...(dto.area !== undefined ? { area: dto.area.trim() || null } : {}),
        ...(dto.address !== undefined ? { address: dto.address.trim() } : {}),
        ...(dto.postalCode !== undefined ? { postalCode: dto.postalCode.trim() || null } : {}),
        ...(dto.latitude !== undefined ? { latitude: dto.latitude.trim() || null } : {}),
        ...(dto.longitude !== undefined ? { longitude: dto.longitude.trim() || null } : {}),
        ...(dto.timezone !== undefined ? { timezone: dto.timezone.trim() } : {}),
        ...(dto.currency !== undefined ? { currency: dto.currency.trim().toUpperCase() } : {}),
        ...(dto.openingTime !== undefined ? { openingTime: normalizeTime(dto.openingTime) } : {}),
        ...(dto.closingTime !== undefined ? { closingTime: normalizeTime(dto.closingTime) } : {}),
        ...(dto.operatingDays !== undefined ? { operatingDays: dto.operatingDays } : {}),
        ...(dto.managerUserId !== undefined ? { managerUserId: dto.managerUserId } : {}),
      })
      .where(eq(branches.id, branchId));

    await this.auditService.record({
      actorUserId,
      branchId,
      action: 'BRANCH_UPDATED',
      resourceType: 'branch',
      resourceId: branchId,
      beforeState: {
        name: existing.name,
        code: existing.code,
        city: existing.city,
      },
      afterState: {
        name: dto.name?.trim() ?? existing.name,
        code: nextCode ?? existing.code,
        city: dto.city?.trim() ?? existing.city,
      },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    const updated = await this.getBranchById(branchId);
    this.realtimePublisher.publishImmediate({
      eventType: 'branch.updated',
      aggregateType: 'BRANCH',
      aggregateId: branchId,
      branchId,
      targetRooms: [RealtimeRoomBuilder.adminGlobal(), RealtimeRoomBuilder.branch(branchId)],
      payload: {
        branchId,
        code: updated.code,
        name: updated.name,
        status: updated.status,
      },
    });
    return updated;
  }

  async updateBranchStatus(
    branchId: string,
    dto: UpdateBranchStatusDto,
    actorUserId: string,
    meta: { ipAddress?: string; userAgent?: string },
  ): Promise<AdminBranchDetailDto> {
    const db = this.databaseService.getClient();

    const [existing] = await db.select().from(branches).where(eq(branches.id, branchId)).limit(1);
    if (!existing) {
      throw new NotFoundException('Branch not found.');
    }

    if (dto.status === 'ARCHIVED' || dto.status === 'INACTIVE') {
      const [activeShowtimes] = await db
        .select({ total: count() })
        .from(showtimes)
        .where(
          and(
            eq(showtimes.branchId, branchId),
            inArray(showtimes.status, ['SCHEDULED', 'PUBLISHED', 'ACTIVE']),
          ),
        );

      if (Number(activeShowtimes?.total ?? 0) > 0) {
        throw new ConflictException(
          'Cannot deactivate or archive a branch with scheduled or active showtimes.',
        );
      }

      const [openBookings] = await db
        .select({ total: count() })
        .from(bookings)
        .where(
          and(eq(bookings.branchId, branchId), inArray(bookings.status, ['PENDING', 'CONFIRMED'])),
        );

      if (Number(openBookings?.total ?? 0) > 0 && dto.status === 'ARCHIVED') {
        throw new ConflictException('Cannot archive a branch with pending or confirmed bookings.');
      }
    }

    const now = new Date();
    await db
      .update(branches)
      .set({
        status: dto.status,
        archivedAt: dto.status === 'ARCHIVED' ? now : null,
      })
      .where(eq(branches.id, branchId));

    await this.auditService.record({
      actorUserId,
      branchId,
      action: 'BRANCH_STATUS_UPDATED',
      resourceType: 'branch',
      resourceId: branchId,
      beforeState: { status: existing.status },
      afterState: { status: dto.status, reason: dto.reason ?? null },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    const updated = await this.getBranchById(branchId);
    this.realtimePublisher.publishImmediate({
      eventType: 'branch.status.changed',
      aggregateType: 'BRANCH',
      aggregateId: branchId,
      branchId,
      targetRooms: [RealtimeRoomBuilder.adminGlobal(), RealtimeRoomBuilder.branch(branchId)],
      payload: {
        branchId,
        code: updated.code,
        name: updated.name,
        previousStatus: existing.status,
        status: dto.status,
      },
    });
    await this.notificationService.notifySuperAdmins({
      branchId,
      category: 'BRANCH_OPERATIONS',
      type: 'BRANCH_STATUS_CHANGED',
      title: `Branch ${updated.name} status changed to ${dto.status}`,
      message: dto.reason?.trim() || `Previous status: ${existing.status}.`,
      relatedEntityType: 'BRANCH',
      relatedEntityId: branchId,
      payload: { branchId, status: dto.status, previousStatus: existing.status },
    });
    return updated;
  }
}
