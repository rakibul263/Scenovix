import { Injectable } from '@nestjs/common';
import { auditLogs, desc, eq } from '@scenovix/database';

import { DatabaseService } from '../../database/database.service';

export interface RecordAuditInput {
  actorUserId?: string | null;
  branchId?: string | null;
  action: string;
  resourceType: string;
  resourceId?: string | null;
  beforeState?: Record<string, unknown> | null;
  afterState?: Record<string, unknown> | null;
  ipAddress?: string | null;
  userAgent?: string | null;
}

const REDACTED_KEYS = new Set([
  'password',
  'passwordHash',
  'password_hash',
  'confirmPassword',
  'token',
  'refreshToken',
  'refresh_token',
  'accessToken',
  'access_token',
  'tokenHash',
  'token_hash',
  'secret',
  'csrfToken',
]);

function sanitizeAuditObject(
  input?: Record<string, unknown> | null,
): Record<string, unknown> | null {
  if (!input) {
    return null;
  }

  const sanitized: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(input)) {
    if (REDACTED_KEYS.has(key)) {
      sanitized[key] = '[REDACTED]';
    } else if (value && typeof value === 'object' && !Array.isArray(value)) {
      sanitized[key] = sanitizeAuditObject(value as Record<string, unknown>);
    } else {
      sanitized[key] = value;
    }
  }
  return sanitized;
}

@Injectable()
export class AuditService {
  constructor(private readonly databaseService: DatabaseService) {}

  async record(input: RecordAuditInput): Promise<void> {
    const db = this.databaseService.getClient();
    await db.insert(auditLogs).values({
      actorUserId: input.actorUserId ?? null,
      branchId: input.branchId ?? null,
      action: input.action,
      resourceType: input.resourceType,
      resourceId: input.resourceId ?? null,
      beforeState: sanitizeAuditObject(input.beforeState),
      afterState: sanitizeAuditObject(input.afterState),
      ipAddress: input.ipAddress ?? null,
      userAgent: input.userAgent ?? null,
    });
  }

  async listRecent(limit = 50, branchId?: string) {
    const db = this.databaseService.getClient();
    const safeLimit = Math.min(Math.max(limit, 1), 200);

    if (branchId) {
      return db
        .select()
        .from(auditLogs)
        .where(eq(auditLogs.branchId, branchId))
        .orderBy(desc(auditLogs.createdAt))
        .limit(safeLimit);
    }

    return db.select().from(auditLogs).orderBy(desc(auditLogs.createdAt)).limit(safeLimit);
  }
}
