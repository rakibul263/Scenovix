import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { and, asc, cashierShifts, eq, posTerminals, userProfiles, users } from '@scenovix/database';
import { PosErrorCode, type PosTerminalDto, type ReceiptPaperWidth } from '@scenovix/shared';

import type { AuthenticatedUserContext } from '../../common/interfaces/request-context.interface';
import { DatabaseService } from '../../database/database.service';
import { AuditService } from '../audit/audit.service';
import type { CreatePosTerminalDto, UpdatePosTerminalDto } from './dto/pos.dto';
import { PosAccessService } from './pos-access.service';

@Injectable()
export class PosTerminalsService {
  constructor(
    private readonly databaseService: DatabaseService,
    private readonly posAccessService: PosAccessService,
    private readonly auditService: AuditService,
  ) {}

  async listBranchTerminals(
    actor: AuthenticatedUserContext,
    requestedBranchId?: string,
  ): Promise<{ branchId: string; terminals: PosTerminalDto[] }> {
    const branch = await this.posAccessService.resolveEmployeeBranchContext(
      actor,
      requestedBranchId,
    );
    const db = this.databaseService.getClient();

    const [terminalRows, openShiftRows] = await Promise.all([
      db
        .select()
        .from(posTerminals)
        .where(eq(posTerminals.branchId, branch.branchId))
        .orderBy(asc(posTerminals.terminalCode)),
      db
        .select({
          shiftId: cashierShifts.id,
          terminalId: cashierShifts.terminalId,
          employeeId: cashierShifts.employeeId,
          openedAt: cashierShifts.openedAt,
          displayName: userProfiles.displayName,
          firstName: userProfiles.firstName,
          lastName: userProfiles.lastName,
          email: users.email,
        })
        .from(cashierShifts)
        .innerJoin(users, eq(users.id, cashierShifts.employeeId))
        .leftJoin(userProfiles, eq(userProfiles.userId, users.id))
        .where(and(eq(cashierShifts.branchId, branch.branchId), eq(cashierShifts.status, 'OPEN'))),
    ]);

    const openShiftByTerminal = new Map(openShiftRows.map((s) => [s.terminalId, s]));

    return {
      branchId: branch.branchId,
      terminals: terminalRows.map((t) => {
        const active = openShiftByTerminal.get(t.id);
        const fullName = active
          ? active.displayName ||
            `${active.firstName ?? ''} ${active.lastName ?? ''}`.trim() ||
            active.email
          : null;
        return {
          id: t.id,
          branchId: t.branchId,
          terminalCode: t.terminalCode,
          name: t.name,
          isActive: t.isActive,
          allowConcurrentShifts: t.allowConcurrentShifts,
          printerConfig: (t.printerConfig as PosTerminalDto['printerConfig']) ?? null,
          deviceMetadata: t.deviceMetadata ?? null,
          lastHeartbeatAt: t.lastHeartbeatAt ? t.lastHeartbeatAt.toISOString() : null,
          activeShift: active
            ? {
                shiftId: active.shiftId,
                employeeId: active.employeeId,
                employeeName: fullName,
                openedAt: active.openedAt.toISOString(),
              }
            : null,
        };
      }),
    };
  }

  async createTerminal(
    actor: AuthenticatedUserContext,
    dto: CreatePosTerminalDto,
    meta?: { ipAddress?: string | null },
  ): Promise<PosTerminalDto> {
    const branch = await this.posAccessService.resolveEmployeeBranchContext(actor, dto.branchId);
    const db = this.databaseService.getClient();

    const [existing] = await db
      .select({ id: posTerminals.id })
      .from(posTerminals)
      .where(
        and(
          eq(posTerminals.branchId, branch.branchId),
          eq(posTerminals.terminalCode, dto.terminalCode.toUpperCase()),
        ),
      )
      .limit(1);

    if (existing) {
      throw new ConflictException({
        error: PosErrorCode.TerminalOccupied,
        message: `Terminal code ${dto.terminalCode} already exists in this branch.`,
      });
    }

    const printerConfig: { paperWidth?: ReceiptPaperWidth; footerNote?: string } = {
      paperWidth: dto.paperWidth ?? '80mm',
      ...(dto.footerNote ? { footerNote: dto.footerNote } : {}),
    };

    const [created] = await db
      .insert(posTerminals)
      .values({
        branchId: branch.branchId,
        terminalCode: dto.terminalCode.toUpperCase(),
        name: dto.name,
        isActive: true,
        allowConcurrentShifts: dto.allowConcurrentShifts ?? false,
        printerConfig,
      })
      .returning();

    await this.auditService.record({
      actorUserId: actor.id,
      branchId: branch.branchId,
      action: 'POS_TERMINAL_CREATED',
      resourceType: 'POS_TERMINAL',
      resourceId: created!.id,
      afterState: {
        terminalCode: created!.terminalCode,
        name: created!.name,
      },
      ipAddress: meta?.ipAddress ?? undefined,
    });

    return {
      id: created!.id,
      branchId: created!.branchId,
      terminalCode: created!.terminalCode,
      name: created!.name,
      isActive: created!.isActive,
      allowConcurrentShifts: created!.allowConcurrentShifts,
      printerConfig: (created!.printerConfig as PosTerminalDto['printerConfig']) ?? null,
      deviceMetadata: created!.deviceMetadata ?? null,
      lastHeartbeatAt: created!.lastHeartbeatAt ? created!.lastHeartbeatAt.toISOString() : null,
      activeShift: null,
    };
  }

  async updateTerminal(
    actor: AuthenticatedUserContext,
    terminalId: string,
    dto: UpdatePosTerminalDto,
    meta?: { ipAddress?: string | null },
  ): Promise<PosTerminalDto> {
    const db = this.databaseService.getClient();
    const [existing] = await db
      .select()
      .from(posTerminals)
      .where(eq(posTerminals.id, terminalId))
      .limit(1);

    if (!existing) {
      throw new NotFoundException({
        error: PosErrorCode.TerminalNotFound,
        message: 'POS terminal not found.',
      });
    }

    await this.posAccessService.verifyEmployeeAccessToTargetBranch(actor, existing.branchId);

    const existingConfig =
      (existing.printerConfig as { paperWidth?: ReceiptPaperWidth; footerNote?: string } | null) ??
      {};
    const nextPrinterConfig = {
      ...existingConfig,
      ...(dto.paperWidth !== undefined ? { paperWidth: dto.paperWidth } : {}),
      ...(dto.footerNote !== undefined ? { footerNote: dto.footerNote } : {}),
    };

    const [updated] = await db
      .update(posTerminals)
      .set({
        ...(dto.name !== undefined ? { name: dto.name } : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
        ...(dto.allowConcurrentShifts !== undefined
          ? { allowConcurrentShifts: dto.allowConcurrentShifts }
          : {}),
        printerConfig: nextPrinterConfig,
      })
      .where(eq(posTerminals.id, terminalId))
      .returning();

    await this.auditService.record({
      actorUserId: actor.id,
      branchId: existing.branchId,
      action: 'POS_TERMINAL_UPDATED',
      resourceType: 'POS_TERMINAL',
      resourceId: updated!.id,
      afterState: {
        isActive: updated!.isActive,
        paperWidth: nextPrinterConfig.paperWidth,
      },
      ipAddress: meta?.ipAddress ?? undefined,
    });

    const list = await this.listBranchTerminals(actor, existing.branchId);
    return list.terminals.find((t) => t.id === terminalId)!;
  }

  async touchHeartbeat(actor: AuthenticatedUserContext, terminalId: string): Promise<void> {
    const db = this.databaseService.getClient();
    const [existing] = await db
      .select()
      .from(posTerminals)
      .where(eq(posTerminals.id, terminalId))
      .limit(1);

    if (!existing) {
      throw new NotFoundException({
        error: PosErrorCode.TerminalNotFound,
        message: 'POS terminal not found.',
      });
    }

    await this.posAccessService.verifyEmployeeAccessToTargetBranch(actor, existing.branchId);

    await db
      .update(posTerminals)
      .set({ lastHeartbeatAt: new Date() })
      .where(eq(posTerminals.id, terminalId));
  }
}
