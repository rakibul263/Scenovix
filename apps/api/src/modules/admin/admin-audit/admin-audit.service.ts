import { Injectable } from '@nestjs/common';
import {
  and,
  asc,
  auditLogs,
  branches,
  count,
  desc,
  eq,
  gte,
  ilike,
  lte,
  or,
  userProfiles,
  users,
} from '@scenovix/database';
import type { AdminAuditLogDto, PaginatedResponse } from '@scenovix/shared';

import { DatabaseService } from '../../../database/database.service';
import { ListAuditLogsQueryDto } from './dto/admin-audit.dto';

function formatActorName(
  firstName: string | null | undefined,
  lastName: string | null | undefined,
  displayName: string | null | undefined,
  email: string | null | undefined,
): string | null {
  if (displayName?.trim()) {
    return displayName.trim();
  }
  const combined = `${firstName ?? ''} ${lastName === '-' ? '' : (lastName ?? '')}`.trim();
  return combined || email || null;
}

@Injectable()
export class AdminAuditService {
  constructor(private readonly databaseService: DatabaseService) {}

  async listAuditLogs(query: ListAuditLogsQueryDto): Promise<PaginatedResponse<AdminAuditLogDto>> {
    const db = this.databaseService.getClient();
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const offset = (page - 1) * limit;

    const conditions = [];

    if (query.from) {
      conditions.push(gte(auditLogs.createdAt, new Date(query.from)));
    }
    if (query.to) {
      conditions.push(lte(auditLogs.createdAt, new Date(query.to)));
    }
    if (query.actorUserId) {
      conditions.push(eq(auditLogs.actorUserId, query.actorUserId));
    }
    if (query.branchId) {
      conditions.push(eq(auditLogs.branchId, query.branchId));
    }
    if (query.action?.trim()) {
      conditions.push(ilike(auditLogs.action, `%${query.action.trim()}%`));
    }
    if (query.resourceType?.trim()) {
      conditions.push(eq(auditLogs.resourceType, query.resourceType.trim()));
    }
    if (query.search?.trim()) {
      const term = `%${query.search.trim()}%`;
      conditions.push(
        or(
          ilike(auditLogs.action, term),
          ilike(auditLogs.resourceType, term),
          ilike(users.email, term),
          ilike(userProfiles.firstName, term),
          ilike(userProfiles.displayName, term),
          ilike(branches.name, term),
          ilike(branches.code, term),
        )!,
      );
    }

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    const [totalRow] = await db
      .select({ total: count() })
      .from(auditLogs)
      .leftJoin(users, eq(users.id, auditLogs.actorUserId))
      .leftJoin(userProfiles, eq(userProfiles.userId, auditLogs.actorUserId))
      .leftJoin(branches, eq(branches.id, auditLogs.branchId))
      .where(whereClause);

    const totalItems = Number(totalRow?.total ?? 0);
    const orderDirection =
      query.sortOrder === 'asc' ? asc(auditLogs.createdAt) : desc(auditLogs.createdAt);

    const rows = await db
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
      .where(whereClause)
      .orderBy(orderDirection)
      .limit(limit)
      .offset(offset);

    const items: AdminAuditLogDto[] = rows.map((row) => ({
      id: row.id,
      actorUserId: row.actorUserId,
      actorName: row.actorUserId
        ? formatActorName(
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
      items,
      meta: {
        page,
        limit,
        totalItems,
        totalPages: totalItems === 0 ? 0 : Math.ceil(totalItems / limit),
      },
    };
  }
}
