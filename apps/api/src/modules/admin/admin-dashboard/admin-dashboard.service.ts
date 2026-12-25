import { Injectable } from '@nestjs/common';
import {
  auditLogs,
  bookings,
  branchEmployees,
  branches,
  count,
  desc,
  eq,
  inArray,
  movies,
  payments,
  roles,
  screens,
  showtimes,
  sql,
  tickets,
  userProfiles,
  userRoles,
  users,
} from '@scenovix/database';
import type {
  AdminAuditLogDto,
  AdminBranchSummaryDto,
  AdminDashboardOverviewDto,
  AdminEmployeeSummaryDto,
  BranchPerformanceItemDto,
  BranchStatusValue,
  RoleCode,
  UserStatusValue,
} from '@scenovix/shared';

import { DatabaseService } from '../../../database/database.service';
import { CatalogueCacheService } from '../../catalogue-cache/catalogue-cache.service';

@Injectable()
export class AdminDashboardService {
  constructor(
    private readonly databaseService: DatabaseService,
    private readonly catalogueCache: CatalogueCacheService,
  ) {}

  async getOverview(): Promise<AdminDashboardOverviewDto> {
    return this.catalogueCache.getOrSet(
      'admin:dashboard:overview',
      async () => this.computeOverview(),
      10_000,
    );
  }

  private async computeOverview(): Promise<AdminDashboardOverviewDto> {
    const db = this.databaseService.getClient();

    const [
      branchRows,
      employeeCountRows,
      activeEmployeeRows,
      screenCountRow,
      movieCountRow,
      showtimeCountRow,
      bookingCountRow,
      ticketCountRow,
      revenueRow,
      recentBranchRows,
      recentEmployeeRows,
      recentAuditRows,
      dbHealthy,
    ] = await Promise.all([
      db
        .select({
          status: branches.status,
          total: count(),
        })
        .from(branches)
        .groupBy(branches.status),
      db
        .select({ total: sql<number>`count(distinct ${branchEmployees.userId})::int` })
        .from(branchEmployees),
      db
        .select({ total: sql<number>`count(distinct ${branchEmployees.userId})::int` })
        .from(branchEmployees)
        .innerJoin(users, eq(users.id, branchEmployees.userId))
        .where(eq(users.status, 'ACTIVE')),
      db.select({ total: count() }).from(screens),
      db.select({ total: count() }).from(movies),
      db.select({ total: count() }).from(showtimes),
      db.select({ total: count() }).from(bookings),
      db.select({ total: count() }).from(tickets),
      db
        .select({
          total: sql<string>`coalesce(sum(${payments.amount}), 0)::numeric(12, 2)::text`,
        })
        .from(payments)
        .where(eq(payments.status, 'PAID')),
      db
        .select({
          id: branches.id,
          name: branches.name,
          code: branches.code,
          slug: branches.slug,
          address: branches.address,
          city: branches.city,
          country: branches.country,
          phone: branches.phone,
          email: branches.email,
          timezone: branches.timezone,
          currency: branches.currency,
          status: branches.status,
          managerUserId: branches.managerUserId,
          createdAt: branches.createdAt,
          updatedAt: branches.updatedAt,
        })
        .from(branches)
        .orderBy(desc(branches.createdAt))
        .limit(5),
      db
        .select({
          id: users.id,
          email: users.email,
          phone: users.phone,
          status: users.status,
          lastLoginAt: users.lastLoginAt,
          createdAt: users.createdAt,
          firstName: userProfiles.firstName,
          lastName: userProfiles.lastName,
        })
        .from(users)
        .innerJoin(branchEmployees, eq(branchEmployees.userId, users.id))
        .leftJoin(userProfiles, eq(userProfiles.userId, users.id))
        .groupBy(users.id, userProfiles.firstName, userProfiles.lastName)
        .orderBy(desc(users.createdAt))
        .limit(5),
      db
        .select({
          id: auditLogs.id,
          actorUserId: auditLogs.actorUserId,
          branchId: auditLogs.branchId,
          action: auditLogs.action,
          resourceType: auditLogs.resourceType,
          resourceId: auditLogs.resourceId,
          beforeState: auditLogs.beforeState,
          afterState: auditLogs.afterState,
          ipAddress: auditLogs.ipAddress,
          userAgent: auditLogs.userAgent,
          createdAt: auditLogs.createdAt,
          actorEmail: users.email,
          actorFirstName: userProfiles.firstName,
          actorLastName: userProfiles.lastName,
          branchName: branches.name,
          branchCode: branches.code,
        })
        .from(auditLogs)
        .leftJoin(users, eq(users.id, auditLogs.actorUserId))
        .leftJoin(userProfiles, eq(userProfiles.userId, users.id))
        .leftJoin(branches, eq(branches.id, auditLogs.branchId))
        .orderBy(desc(auditLogs.createdAt))
        .limit(8),
      this.databaseService.checkHealth().catch(() => false),
    ]);

    const statusCounts = new Map<BranchStatusValue, number>([
      ['ACTIVE', 0],
      ['INACTIVE', 0],
      ['MAINTENANCE', 0],
      ['ARCHIVED', 0],
    ]);

    let totalBranches = 0;
    for (const row of branchRows) {
      const status = row.status as BranchStatusValue;
      statusCounts.set(status, Number(row.total));
      totalBranches += Number(row.total);
    }

    const recentBranchIds = recentBranchRows.map((b) => b.id);
    const managerIds = recentBranchRows
      .map((b) => b.managerUserId)
      .filter((id): id is string => Boolean(id));

    const [empPerBranch, screenPerBranch, managers] = await Promise.all([
      recentBranchIds.length > 0
        ? db
            .select({ branchId: branchEmployees.branchId, total: count() })
            .from(branchEmployees)
            .where(inArray(branchEmployees.branchId, recentBranchIds))
            .groupBy(branchEmployees.branchId)
        : Promise.resolve([]),
      recentBranchIds.length > 0
        ? db
            .select({ branchId: screens.branchId, total: count() })
            .from(screens)
            .where(inArray(screens.branchId, recentBranchIds))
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

    const empCountMap = new Map(empPerBranch.map((e) => [e.branchId, Number(e.total)]));
    const screenCountMap = new Map(screenPerBranch.map((s) => [s.branchId, Number(s.total)]));
    const managerMap = new Map(
      managers.map((m) => [
        m.id,
        {
          id: m.id,
          name: `${m.firstName ?? ''} ${m.lastName ?? ''}`.trim() || m.email || 'Manager',
          email: m.email,
        },
      ]),
    );

    const recentBranches: AdminBranchSummaryDto[] = recentBranchRows.map((b) => ({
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
      employeeCount: empCountMap.get(b.id) ?? 0,
      screenCount: screenCountMap.get(b.id) ?? 0,
      createdAt: b.createdAt.toISOString(),
      updatedAt: b.updatedAt.toISOString(),
    }));

    const recentEmpIds = recentEmployeeRows.map((e) => e.id);
    const [recentEmpRoles, recentEmpBranches] = await Promise.all([
      recentEmpIds.length > 0
        ? db
            .select({
              userId: userRoles.userId,
              roleCode: roles.code,
            })
            .from(userRoles)
            .innerJoin(roles, eq(roles.id, userRoles.roleId))
            .where(inArray(userRoles.userId, recentEmpIds))
        : Promise.resolve([]),
      recentEmpIds.length > 0
        ? db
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
            .where(inArray(branchEmployees.userId, recentEmpIds))
        : Promise.resolve([]),
    ]);

    const recentEmployees: AdminEmployeeSummaryDto[] = recentEmployeeRows.map((e) => {
      const firstName = e.firstName ?? '';
      const lastName = e.lastName ?? '';
      return {
        id: e.id,
        firstName,
        lastName,
        fullName: `${firstName} ${lastName}`.trim() || e.email || 'Employee',
        email: e.email,
        phone: e.phone,
        status: e.status as UserStatusValue,
        roles: Array.from(
          new Set(
            recentEmpRoles.filter((r) => r.userId === e.id).map((r) => r.roleCode as RoleCode),
          ),
        ),
        branches: recentEmpBranches
          .filter((b) => b.userId === e.id)
          .map((b) => ({
            branchId: b.branchId,
            branchCode: b.branchCode,
            branchName: b.branchName,
            branchStatus: b.branchStatus as BranchStatusValue,
            employeeCode: b.employeeCode,
            jobTitle: b.jobTitle,
            employeeStatus: b.employeeStatus,
            assignedAt: b.assignedAt.toISOString(),
          })),
        lastLoginAt: e.lastLoginAt ? e.lastLoginAt.toISOString() : null,
        createdAt: e.createdAt.toISOString(),
      };
    });

    const recentActivities: AdminAuditLogDto[] = recentAuditRows.map((row) => ({
      id: row.id,
      actorUserId: row.actorUserId,
      actorName:
        `${row.actorFirstName ?? ''} ${row.actorLastName ?? ''}`.trim() || row.actorEmail || null,
      actorEmail: row.actorEmail,
      branchId: row.branchId,
      branchName: row.branchName,
      branchCode: row.branchCode,
      action: row.action,
      resourceType: row.resourceType,
      resourceId: row.resourceId,
      beforeState: row.beforeState,
      afterState: row.afterState,
      ipAddress: row.ipAddress,
      userAgent: row.userAgent,
      createdAt: row.createdAt.toISOString(),
    }));

    return {
      stats: {
        totalBranches,
        activeBranches: statusCounts.get('ACTIVE') ?? 0,
        inactiveBranches: statusCounts.get('INACTIVE') ?? 0,
        archivedBranches: statusCounts.get('ARCHIVED') ?? 0,
        totalEmployees: Number(employeeCountRows[0]?.total ?? 0),
        activeEmployees: Number(activeEmployeeRows[0]?.total ?? 0),
        totalScreens: Number(screenCountRow[0]?.total ?? 0),
        totalMovies: Number(movieCountRow[0]?.total ?? 0),
        totalShowtimes: Number(showtimeCountRow[0]?.total ?? 0),
        totalBookings: Number(bookingCountRow[0]?.total ?? 0),
        totalTicketsSold: Number(ticketCountRow[0]?.total ?? 0),
        totalRevenue: revenueRow[0]?.total ?? '0.00',
        currency: 'BDT',
      },
      branchStatusDistribution: (['ACTIVE', 'INACTIVE', 'MAINTENANCE', 'ARCHIVED'] as const).map(
        (status) => ({
          status,
          count: statusCounts.get(status) ?? 0,
        }),
      ),
      recentBranches,
      recentEmployees,
      recentActivities,
      systemHealth: {
        apiStatus: 'healthy',
        databaseConnected: dbHealthy,
        checkedAt: new Date().toISOString(),
      },
    };
  }

  async getBranchPerformance(): Promise<BranchPerformanceItemDto[]> {
    const db = this.databaseService.getClient();

    const [allBranches, empCounts, screenCounts, showtimeCounts, bookingAggs] = await Promise.all([
      db
        .select({
          id: branches.id,
          name: branches.name,
          code: branches.code,
          city: branches.city,
          status: branches.status,
          currency: branches.currency,
        })
        .from(branches)
        .orderBy(branches.createdAt),
      db
        .select({ branchId: branchEmployees.branchId, total: count() })
        .from(branchEmployees)
        .groupBy(branchEmployees.branchId),
      db
        .select({ branchId: screens.branchId, total: count() })
        .from(screens)
        .groupBy(screens.branchId),
      db
        .select({ branchId: showtimes.branchId, total: count() })
        .from(showtimes)
        .groupBy(showtimes.branchId),
      db
        .select({
          branchId: bookings.branchId,
          totalBookings: count(),
          revenue: sql<string>`coalesce(sum(case when ${bookings.status} = 'CONFIRMED' then ${bookings.totalAmount} else 0 end), 0)::numeric(12, 2)::text`,
        })
        .from(bookings)
        .groupBy(bookings.branchId),
    ]);

    const empMap = new Map(empCounts.map((r) => [r.branchId, Number(r.total)]));
    const screenMap = new Map(screenCounts.map((r) => [r.branchId, Number(r.total)]));
    const showtimeMap = new Map(showtimeCounts.map((r) => [r.branchId, Number(r.total)]));
    const bookingMap = new Map(
      bookingAggs.map((r) => [r.branchId, { count: Number(r.totalBookings), revenue: r.revenue }]),
    );

    return allBranches.map((b) => {
      const bookingInfo = bookingMap.get(b.id);
      return {
        branchId: b.id,
        branchName: b.name,
        branchCode: b.code,
        city: b.city,
        status: b.status as BranchStatusValue,
        employeeCount: empMap.get(b.id) ?? 0,
        screenCount: screenMap.get(b.id) ?? 0,
        showtimeCount: showtimeMap.get(b.id) ?? 0,
        bookingCount: bookingInfo?.count ?? 0,
        revenue: bookingInfo?.revenue ?? '0.00',
        currency: b.currency,
      };
    });
  }
}
