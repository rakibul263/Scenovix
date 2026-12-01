import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  and as dAnd,
  asc as dAsc,
  branches as branchesTable,
  cashierShifts as cashierShiftsTable,
  cashReconciliations as cashReconciliationsTable,
  count as dCount,
  desc as dDesc,
  eq as dEq,
  inArray as dInArray,
  posCashAdjustments as posCashAdjustmentsTable,
  posTerminals as posTerminalsTable,
  userProfiles as userProfilesTable,
  users as usersTable,
} from '@scenovix/database';
import {
  addMinorUnits,
  type CashierShiftDto,
  type CashReconciliationDto,
  formatMinorUnitsToDecimal,
  type PaginatedResponse,
  parseDecimalToMinorUnits,
  type PosCashAdjustmentDto,
  PosErrorCode,
  type PosShiftDetailDto,
} from '@scenovix/shared';

import type { AuthenticatedUserContext } from '../../common/interfaces/request-context.interface';
import { DatabaseService } from '../../database/database.service';
import { AuditService } from '../audit/audit.service';
import type { DbExecutor } from '../inventory/inventory-initialization.service';
import type {
  ApproveCashierShiftDto,
  CloseCashierShiftDto,
  CreateCashAdjustmentDto,
  ListPosShiftsQueryDto,
  OpenCashierShiftDto,
} from './dto/pos.dto';
import { PosAccessService } from './pos-access.service';
import { calculateShiftExpectedCashDecimal, computeShiftVarianceAndStatus } from './pos-math.utils';
import { PosRealtimeService } from './pos-realtime.service';

@Injectable()
export class PosShiftsService {
  constructor(
    private readonly databaseService: DatabaseService,
    private readonly posAccessService: PosAccessService,
    private readonly auditService: AuditService,
    private readonly posRealtimeService: PosRealtimeService,
  ) {}

  async getActiveShiftForActor(
    actor: AuthenticatedUserContext,
    requestedBranchId?: string,
  ): Promise<{ branchId: string; shift: PosShiftDetailDto | null }> {
    const branch = await this.posAccessService.resolveEmployeeBranchContext(
      actor,
      requestedBranchId,
    );
    const db = this.databaseService.getClient();

    const [openShift] = await db
      .select()
      .from(cashierShiftsTable)
      .where(
        dAnd(
          dEq(cashierShiftsTable.employeeId, actor.id),
          dEq(cashierShiftsTable.branchId, branch.branchId),
          dEq(cashierShiftsTable.status, 'OPEN'),
        ),
      )
      .limit(1);

    if (!openShift) {
      return { branchId: branch.branchId, shift: null };
    }

    const detail = await this.loadShiftDetail(db, openShift.id);
    return { branchId: branch.branchId, shift: detail };
  }

  async openShift(
    actor: AuthenticatedUserContext,
    dto: OpenCashierShiftDto,
    meta?: { ipAddress?: string | null },
  ): Promise<PosShiftDetailDto> {
    const db = this.databaseService.getClient();
    const [terminalRow] = await db
      .select()
      .from(posTerminalsTable)
      .where(dEq(posTerminalsTable.id, dto.terminalId))
      .limit(1);

    if (!terminalRow) {
      throw new NotFoundException({
        error: PosErrorCode.TerminalNotFound,
        message: 'POS terminal not found.',
      });
    }

    const branch = await this.posAccessService.verifyEmployeeAccessToTargetBranch(
      actor,
      terminalRow.branchId,
    );

    const createdShiftId = await db.transaction(async (tx) => {
      const terminal = await this.posAccessService.assertTerminalInBranch(
        tx,
        dto.terminalId,
        branch.branchId,
        true,
      );

      const [existingEmployeeShift] = await tx
        .select()
        .from(cashierShiftsTable)
        .where(
          dAnd(
            dEq(cashierShiftsTable.employeeId, actor.id),
            dEq(cashierShiftsTable.branchId, branch.branchId),
            dEq(cashierShiftsTable.status, 'OPEN'),
          ),
        )
        .for('update')
        .limit(1);

      if (existingEmployeeShift) {
        throw new ConflictException({
          error: PosErrorCode.ShiftAlreadyOpen,
          message: 'You already have an active open shift in this branch.',
        });
      }

      if (!terminal.allowConcurrentShifts) {
        const [terminalOpenShift] = await tx
          .select()
          .from(cashierShiftsTable)
          .where(
            dAnd(
              dEq(cashierShiftsTable.terminalId, terminal.id),
              dEq(cashierShiftsTable.status, 'OPEN'),
            ),
          )
          .for('update')
          .limit(1);

        if (terminalOpenShift) {
          throw new ConflictException({
            error: PosErrorCode.TerminalOccupied,
            message: `Terminal ${terminal.terminalCode} already has an open shift.`,
          });
        }
      }

      const [created] = await tx
        .insert(cashierShiftsTable)
        .values({
          branchId: branch.branchId,
          terminalId: terminal.id,
          employeeId: actor.id,
          status: 'OPEN',
          openingCashBalance: formatMinorUnitsToDecimal(
            parseDecimalToMinorUnits(dto.openingCashBalance),
          ),
          currency: branch.branchCurrency,
          openingNotes: dto.openingNotes?.trim() || null,
          approvalStatus: 'NOT_REQUIRED',
        })
        .returning({ id: cashierShiftsTable.id });

      await tx
        .update(posTerminalsTable)
        .set({ lastHeartbeatAt: new Date() })
        .where(dEq(posTerminalsTable.id, terminal.id));

      return created!.id;
    });

    await this.auditService.record({
      actorUserId: actor.id,
      branchId: branch.branchId,
      action: 'POS_SHIFT_OPENED',
      resourceType: 'CASHIER_SHIFT',
      resourceId: createdShiftId,
      afterState: {
        terminalId: dto.terminalId,
        openingCashBalance: dto.openingCashBalance,
      },
      ipAddress: meta?.ipAddress ?? undefined,
    });

    this.posRealtimeService.emitBranchEventAfterCommit('pos.shift.updated', branch.branchId, {
      shiftId: createdShiftId,
      terminalId: dto.terminalId,
      summary: { status: 'OPEN' },
      canonicalOverride: 'pos.shift.opened',
    });

    return this.loadShiftDetail(db, createdShiftId);
  }

  async createCashAdjustment(
    actor: AuthenticatedUserContext,
    shiftId: string,
    dto: CreateCashAdjustmentDto,
    meta?: { ipAddress?: string | null },
  ): Promise<PosShiftDetailDto> {
    const db = this.databaseService.getClient();
    const amountMinor = parseDecimalToMinorUnits(dto.amount);
    if (amountMinor <= 0n) {
      throw new BadRequestException({
        error: PosErrorCode.InsufficientCashTendered,
        message: 'Cash adjustment amount must be greater than zero.',
      });
    }

    const signedMinor = dto.adjustmentType === 'PAID_IN' ? amountMinor : -amountMinor;
    const [shiftLookup] = await db
      .select()
      .from(cashierShiftsTable)
      .where(dEq(cashierShiftsTable.id, shiftId))
      .limit(1);

    if (!shiftLookup) {
      throw new NotFoundException({
        error: PosErrorCode.ShiftNotFound,
        message: 'Cashier shift not found.',
      });
    }

    await this.posAccessService.verifyEmployeeAccessToTargetBranch(actor, shiftLookup.branchId);

    const updatedBranchId = await db.transaction(async (tx) => {
      const [lockedShift] = await tx
        .select()
        .from(cashierShiftsTable)
        .where(dEq(cashierShiftsTable.id, shiftId))
        .for('update')
        .limit(1);

      if (!lockedShift || lockedShift.status !== 'OPEN') {
        throw new ConflictException({
          error: PosErrorCode.ShiftClosed,
          message: 'Cash adjustments can only be recorded on an OPEN shift.',
        });
      }

      const nextAdjustmentMinor = addMinorUnits(
        parseDecimalToMinorUnits(lockedShift.cashAdjustmentsTotal),
        signedMinor,
      );

      await tx.insert(posCashAdjustmentsTable).values({
        shiftId: lockedShift.id,
        branchId: lockedShift.branchId,
        createdByUserId: actor.id,
        adjustmentType: dto.adjustmentType,
        signedAmount: formatMinorUnitsToDecimal(signedMinor),
        currency: lockedShift.currency,
        reason: dto.reason.trim(),
      });

      await tx
        .update(cashierShiftsTable)
        .set({
          cashAdjustmentsTotal: formatMinorUnitsToDecimal(nextAdjustmentMinor),
        })
        .where(dEq(cashierShiftsTable.id, lockedShift.id));

      return lockedShift.branchId;
    });

    await this.auditService.record({
      actorUserId: actor.id,
      branchId: updatedBranchId,
      action: 'POS_CASH_ADJUSTMENT_RECORDED',
      resourceType: 'CASHIER_SHIFT',
      resourceId: shiftId,
      afterState: {
        adjustmentType: dto.adjustmentType,
        signedAmount: formatMinorUnitsToDecimal(signedMinor),
        reason: dto.reason,
      },
      ipAddress: meta?.ipAddress ?? undefined,
    });

    this.posRealtimeService.emitBranchEventAfterCommit('pos.shift.updated', updatedBranchId, {
      shiftId,
      summary: { adjustmentType: dto.adjustmentType },
    });

    return this.loadShiftDetail(db, shiftId);
  }

  async closeShift(
    actor: AuthenticatedUserContext,
    shiftId: string,
    dto: CloseCashierShiftDto,
    meta?: { ipAddress?: string | null },
  ): Promise<PosShiftDetailDto> {
    const db = this.databaseService.getClient();
    const [shiftLookup] = await db
      .select()
      .from(cashierShiftsTable)
      .where(dEq(cashierShiftsTable.id, shiftId))
      .limit(1);

    if (!shiftLookup) {
      throw new NotFoundException({
        error: PosErrorCode.ShiftNotFound,
        message: 'Cashier shift not found.',
      });
    }

    const branch = await this.posAccessService.verifyEmployeeAccessToTargetBranch(
      actor,
      shiftLookup.branchId,
    );

    const outcome = await db.transaction(async (tx) => {
      const [lockedShift] = await tx
        .select()
        .from(cashierShiftsTable)
        .where(dEq(cashierShiftsTable.id, shiftId))
        .for('update')
        .limit(1);

      if (!lockedShift) {
        throw new NotFoundException({
          error: PosErrorCode.ShiftNotFound,
          message: 'Cashier shift not found.',
        });
      }

      if (lockedShift.status !== 'OPEN') {
        throw new ConflictException({
          error: PosErrorCode.ShiftClosed,
          message: `Shift is already ${lockedShift.status}.`,
        });
      }

      const expectedCash = calculateShiftExpectedCashDecimal({
        openingCashBalance: lockedShift.openingCashBalance,
        cashSalesTotal: lockedShift.cashSalesTotal,
        cashRefundsTotal: lockedShift.cashRefundsTotal,
        cashAdjustmentsTotal: lockedShift.cashAdjustmentsTotal,
      });

      const actualCash = formatMinorUnitsToDecimal(
        parseDecimalToMinorUnits(dto.closingCashBalance),
      );
      const { difference, status, requiresApproval } = computeShiftVarianceAndStatus({
        expectedCash,
        actualCash,
      });

      const now = new Date();
      const nextStatus = requiresApproval ? 'CLOSED' : 'RECONCILED';
      const nextApprovalStatus = requiresApproval ? 'PENDING_APPROVAL' : 'NOT_REQUIRED';

      await tx
        .update(cashierShiftsTable)
        .set({
          status: nextStatus,
          closingCashBalance: actualCash,
          closingNotes: dto.closingNotes?.trim() || null,
          approvalStatus: nextApprovalStatus,
          closedAt: now,
        })
        .where(dEq(cashierShiftsTable.id, lockedShift.id));

      await tx.insert(cashReconciliationsTable).values({
        shiftId: lockedShift.id,
        branchId: lockedShift.branchId,
        reconciledBy: actor.id,
        expectedCash,
        actualCash,
        difference,
        currency: lockedShift.currency,
        status,
        notes: dto.reconciliationNotes?.trim() || dto.closingNotes?.trim() || null,
        reconciledAt: now,
      });

      return {
        expectedCash,
        actualCash,
        difference,
        reconciliationStatus: status,
        approvalStatus: nextApprovalStatus,
      };
    });

    await this.auditService.record({
      actorUserId: actor.id,
      branchId: branch.branchId,
      action: 'POS_SHIFT_CLOSED',
      resourceType: 'CASHIER_SHIFT',
      resourceId: shiftId,
      afterState: outcome,
      ipAddress: meta?.ipAddress ?? undefined,
    });

    this.posRealtimeService.emitBranchEventAfterCommit('pos.shift.updated', branch.branchId, {
      shiftId,
      summary: outcome,
      canonicalOverride: 'pos.shift.closed',
    });
    this.posRealtimeService.emitBranchEventAfterCommit(
      'pos.reconciliation.updated',
      branch.branchId,
      {
        shiftId,
        summary: outcome,
      },
    );

    return this.loadShiftDetail(db, shiftId);
  }

  async approveShift(
    actor: AuthenticatedUserContext,
    shiftId: string,
    dto: ApproveCashierShiftDto,
    meta?: { ipAddress?: string | null },
  ): Promise<PosShiftDetailDto> {
    const db = this.databaseService.getClient();
    const [shiftLookup] = await db
      .select()
      .from(cashierShiftsTable)
      .where(dEq(cashierShiftsTable.id, shiftId))
      .limit(1);

    if (!shiftLookup) {
      throw new NotFoundException({
        error: PosErrorCode.ShiftNotFound,
        message: 'Cashier shift not found.',
      });
    }

    const branch = await this.posAccessService.verifyEmployeeAccessToTargetBranch(
      actor,
      shiftLookup.branchId,
    );

    await db.transaction(async (tx) => {
      const [lockedShift] = await tx
        .select()
        .from(cashierShiftsTable)
        .where(dEq(cashierShiftsTable.id, shiftId))
        .for('update')
        .limit(1);

      if (!lockedShift) {
        throw new NotFoundException({
          error: PosErrorCode.ShiftNotFound,
          message: 'Cashier shift not found.',
        });
      }

      if (lockedShift.status === 'OPEN') {
        throw new ConflictException({
          error: PosErrorCode.ShiftClosed,
          message: 'Shift must be closed before supervisor approval.',
        });
      }

      if (lockedShift.employeeId === actor.id) {
        throw new ForbiddenException({
          error: PosErrorCode.ShiftSelfApprovalForbidden,
          message: 'Cashiers cannot approve or reject their own shift variance.',
        });
      }

      await tx
        .update(cashierShiftsTable)
        .set({
          status: dto.decision === 'APPROVED' ? 'RECONCILED' : 'CLOSED',
          approvalStatus: dto.decision,
          approvedByUserId: actor.id,
          approvedAt: new Date(),
          approvalNotes: dto.notes?.trim() || null,
        })
        .where(dEq(cashierShiftsTable.id, lockedShift.id));
    });

    await this.auditService.record({
      actorUserId: actor.id,
      branchId: branch.branchId,
      action:
        dto.decision === 'APPROVED'
          ? 'POS_SHIFT_RECONCILIATION_APPROVED'
          : 'POS_SHIFT_RECONCILIATION_REJECTED',
      resourceType: 'CASHIER_SHIFT',
      resourceId: shiftId,
      afterState: {
        decision: dto.decision,
        notes: dto.notes ?? null,
      },
      ipAddress: meta?.ipAddress ?? undefined,
    });

    this.posRealtimeService.emitBranchEventAfterCommit(
      'pos.reconciliation.updated',
      branch.branchId,
      {
        shiftId,
        summary: { approvalStatus: dto.decision },
      },
    );

    return this.loadShiftDetail(db, shiftId);
  }

  async listShifts(
    actor: AuthenticatedUserContext,
    query: ListPosShiftsQueryDto,
  ): Promise<PaginatedResponse<CashierShiftDto>> {
    const branch = await this.posAccessService.resolveEmployeeBranchContext(actor, query.branchId);
    const db = this.databaseService.getClient();
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const offset = (page - 1) * limit;

    const conditions = [dEq(cashierShiftsTable.branchId, branch.branchId)];
    if (query.status) {
      conditions.push(dEq(cashierShiftsTable.status, query.status));
    }
    if (query.approvalStatus) {
      conditions.push(dEq(cashierShiftsTable.approvalStatus, query.approvalStatus));
    }

    const whereExpr = dAnd(...conditions);
    const [totalRow] = await db
      .select({ total: dCount() })
      .from(cashierShiftsTable)
      .where(whereExpr);

    const rows = await db
      .select()
      .from(cashierShiftsTable)
      .where(whereExpr)
      .orderBy(dDesc(cashierShiftsTable.openedAt))
      .limit(limit)
      .offset(offset);

    const items = await this.hydrateShifts(db, rows);
    const total = Number(totalRow?.total ?? 0);

    return {
      items,
      meta: {
        page,
        limit,
        totalItems: total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
  }

  async getShiftDetailForActor(
    actor: AuthenticatedUserContext,
    shiftId: string,
  ): Promise<PosShiftDetailDto> {
    const db = this.databaseService.getClient();
    const [shift] = await db
      .select({ id: cashierShiftsTable.id, branchId: cashierShiftsTable.branchId })
      .from(cashierShiftsTable)
      .where(dEq(cashierShiftsTable.id, shiftId))
      .limit(1);

    if (!shift) {
      throw new NotFoundException({
        error: PosErrorCode.ShiftNotFound,
        message: 'Cashier shift not found.',
      });
    }

    await this.posAccessService.verifyEmployeeAccessToTargetBranch(actor, shift.branchId);
    return this.loadShiftDetail(db, shiftId);
  }

  async loadShiftDetail(executor: DbExecutor, shiftId: string): Promise<PosShiftDetailDto> {
    const [shiftRow] = await executor
      .select()
      .from(cashierShiftsTable)
      .where(dEq(cashierShiftsTable.id, shiftId))
      .limit(1);

    if (!shiftRow) {
      throw new NotFoundException({
        error: PosErrorCode.ShiftNotFound,
        message: 'Cashier shift not found.',
      });
    }

    const [hydrated] = await this.hydrateShifts(executor, [shiftRow]);
    const adjRows = await executor
      .select({
        adj: posCashAdjustmentsTable,
        displayName: userProfilesTable.displayName,
        firstName: userProfilesTable.firstName,
        lastName: userProfilesTable.lastName,
        email: usersTable.email,
      })
      .from(posCashAdjustmentsTable)
      .innerJoin(usersTable, dEq(usersTable.id, posCashAdjustmentsTable.createdByUserId))
      .leftJoin(userProfilesTable, dEq(userProfilesTable.userId, usersTable.id))
      .where(dEq(posCashAdjustmentsTable.shiftId, shiftId))
      .orderBy(dAsc(posCashAdjustmentsTable.createdAt));

    const adjustments: PosCashAdjustmentDto[] = adjRows.map((r) => ({
      id: r.adj.id,
      shiftId: r.adj.shiftId,
      adjustmentType: r.adj.adjustmentType,
      signedAmount: r.adj.signedAmount,
      currency: r.adj.currency,
      reason: r.adj.reason,
      createdByUserId: r.adj.createdByUserId,
      createdByName: r.displayName || `${r.firstName ?? ''} ${r.lastName ?? ''}`.trim() || r.email,
      createdAt: r.adj.createdAt.toISOString(),
    }));

    return {
      ...hydrated!,
      adjustments,
    };
  }

  async hydrateShifts(
    executor: DbExecutor,
    rows: Array<typeof cashierShiftsTable.$inferSelect>,
  ): Promise<CashierShiftDto[]> {
    if (rows.length === 0) return [];

    const branchIds = Array.from(new Set(rows.map((r) => r.branchId)));
    const terminalIds = Array.from(new Set(rows.map((r) => r.terminalId)));
    const userIds = Array.from(
      new Set(
        rows.flatMap((r) => [r.employeeId, ...(r.approvedByUserId ? [r.approvedByUserId] : [])]),
      ),
    );
    const shiftIds = rows.map((r) => r.id);

    const [branchRows, terminalRows, userRows, recRows] = await Promise.all([
      executor.select().from(branchesTable).where(dInArray(branchesTable.id, branchIds)),
      executor.select().from(posTerminalsTable).where(dInArray(posTerminalsTable.id, terminalIds)),
      executor
        .select({
          id: usersTable.id,
          email: usersTable.email,
          displayName: userProfilesTable.displayName,
          firstName: userProfilesTable.firstName,
          lastName: userProfilesTable.lastName,
        })
        .from(usersTable)
        .leftJoin(userProfilesTable, dEq(userProfilesTable.userId, usersTable.id))
        .where(dInArray(usersTable.id, userIds)),
      executor
        .select()
        .from(cashReconciliationsTable)
        .where(dInArray(cashReconciliationsTable.shiftId, shiftIds)),
    ]);

    const recUserIds = Array.from(new Set(recRows.map((r) => r.reconciledBy))).filter(
      (id) => !userIds.includes(id),
    );
    const extraUsers =
      recUserIds.length > 0
        ? await executor
            .select({
              id: usersTable.id,
              email: usersTable.email,
              displayName: userProfilesTable.displayName,
              firstName: userProfilesTable.firstName,
              lastName: userProfilesTable.lastName,
            })
            .from(usersTable)
            .leftJoin(userProfilesTable, dEq(userProfilesTable.userId, usersTable.id))
            .where(dInArray(usersTable.id, recUserIds))
        : [];

    const branchMap = new Map(branchRows.map((b) => [b.id, b]));
    const termMap = new Map(terminalRows.map((t) => [t.id, t]));
    const userMap = new Map([...userRows, ...extraUsers].map((u) => [u.id, u]));
    const recMap = new Map(recRows.map((r) => [r.shiftId, r]));

    const formatUserName = (u?: (typeof userRows)[number]) =>
      u ? u.displayName || `${u.firstName ?? ''} ${u.lastName ?? ''}`.trim() || u.email : null;

    return rows.map((row) => {
      const br = branchMap.get(row.branchId);
      const term = termMap.get(row.terminalId);
      const emp = userMap.get(row.employeeId);
      const approver = row.approvedByUserId ? userMap.get(row.approvedByUserId) : undefined;
      const rec = recMap.get(row.id);

      const expectedCashInDrawer = calculateShiftExpectedCashDecimal({
        openingCashBalance: row.openingCashBalance,
        cashSalesTotal: row.cashSalesTotal,
        cashRefundsTotal: row.cashRefundsTotal,
        cashAdjustmentsTotal: row.cashAdjustmentsTotal,
      });

      const reconciliation: CashReconciliationDto | null = rec
        ? {
            id: rec.id,
            shiftId: rec.shiftId,
            branchId: rec.branchId,
            reconciledBy: rec.reconciledBy,
            reconciledByName: formatUserName(userMap.get(rec.reconciledBy)),
            expectedCash: rec.expectedCash,
            actualCash: rec.actualCash,
            difference: rec.difference,
            currency: rec.currency,
            status: rec.status,
            notes: rec.notes ?? null,
            reconciledAt: rec.reconciledAt.toISOString(),
          }
        : null;

      return {
        id: row.id,
        branchId: row.branchId,
        branchName: br?.name ?? null,
        terminalId: row.terminalId,
        terminalCode: term?.terminalCode ?? null,
        terminalName: term?.name ?? null,
        employeeId: row.employeeId,
        employeeName: formatUserName(emp),
        employeeEmail: emp?.email ?? null,
        status: row.status,
        openingCashBalance: row.openingCashBalance,
        closingCashBalance: row.closingCashBalance ?? null,
        cashSalesTotal: row.cashSalesTotal,
        cardSalesTotal: row.cardSalesTotal,
        mobileSalesTotal: row.mobileSalesTotal,
        otherSalesTotal: row.otherSalesTotal,
        cashRefundsTotal: row.cashRefundsTotal,
        cashAdjustmentsTotal: row.cashAdjustmentsTotal,
        expectedCashInDrawer,
        transactionCount: row.transactionCount,
        currency: row.currency,
        openingNotes: row.openingNotes ?? null,
        closingNotes: row.closingNotes ?? null,
        approvalStatus: row.approvalStatus,
        approvedByUserId: row.approvedByUserId ?? null,
        approvedByName: formatUserName(approver),
        approvedAt: row.approvedAt ? row.approvedAt.toISOString() : null,
        approvalNotes: row.approvalNotes ?? null,
        openedAt: row.openedAt.toISOString(),
        closedAt: row.closedAt ? row.closedAt.toISOString() : null,
        reconciliation,
      };
    });
  }
}
