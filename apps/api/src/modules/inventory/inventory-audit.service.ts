import { Injectable } from '@nestjs/common';

import { AuditService } from '../audit/audit.service';

export interface InventoryAuditContext {
  actorUserId?: string | null;
  branchId?: string | null;
  action: string;
  resourceType: string;
  resourceId: string;
  beforeState?: Record<string, unknown>;
  afterState?: Record<string, unknown>;
  ipAddress?: string;
  userAgent?: string;
}

@Injectable()
export class InventoryAuditService {
  constructor(private readonly auditService: AuditService) {}

  async record(input: InventoryAuditContext): Promise<void> {
    await this.auditService.record({
      actorUserId: input.actorUserId ?? undefined,
      branchId: input.branchId ?? undefined,
      action: input.action,
      resourceType: input.resourceType,
      resourceId: input.resourceId,
      beforeState: input.beforeState,
      afterState: input.afterState,
      ipAddress: input.ipAddress,
      userAgent: input.userAgent,
    });
  }
}
