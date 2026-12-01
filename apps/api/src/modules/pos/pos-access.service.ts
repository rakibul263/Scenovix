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
  branchEmployees,
  branches,
  cashierShifts,
  eq,
  posTerminals,
  userProfiles,
  users,
} from '@scenovix/database';
import { PosErrorCode, RoleCode } from '@scenovix/shared';

import type { AuthenticatedUserContext } from '../../common/interfaces/request-context.interface';
import { DatabaseService } from '../../database/database.service';
import { BranchAccessService } from '../branch-access/branch-access.service';
import type { DbExecutor } from '../inventory/inventory-initialization.service';

export interface ResolvedPosBranchContext {
  branchId: string;
  branchCode: string;
  branchName: string;
  branchCurrency: string;
  branchTimezone: string;
  isSuperAdmin: boolean;
}

@Injectable()
export class PosAccessService {
  constructor(
    private readonly databaseService: DatabaseService,
    private readonly branchAccessService: BranchAccessService,
  ) {}

  async resolveEmployeeBranchContext(
    actor: AuthenticatedUserContext,
    requestedBranchId?: string,
    executor?: DbExecutor,
  ): Promise<ResolvedPosBranchContext> {
    const db = executor ?? this.databaseService.getClient();
    const isSuperAdmin = actor.roles.includes(RoleCode.SuperAdmin);

    if (isSuperAdmin) {
      const branchQuery = requestedBranchId
        ? db
            .select()
            .from(branches)
            .where(and(eq(branches.id, requestedBranchId), eq(branches.status, 'ACTIVE')))
            .limit(1)
        : db
            .select()
            .from(branches)
            .where(eq(branches.status, 'ACTIVE'))
            .orderBy(asc(branches.code))
            .limit(1);

      const [branch] = await branchQuery;
      if (!branch) {
        throw new NotFoundException({
          error: PosErrorCode.BranchAccessDenied,
          message: 'Active target branch was not found.',
        });
      }

      return {
        branchId: branch.id,
        branchCode: branch.code,
        branchName: branch.name,
        branchCurrency: branch.currency,
        branchTimezone: branch.timezone,
        isSuperAdmin: true,
      };
    }

    const assignedRows = await db
      .select({
        branchId: branches.id,
        branchCode: branches.code,
        branchName: branches.name,
        branchCurrency: branches.currency,
        branchTimezone: branches.timezone,
      })
      .from(branchEmployees)
      .innerJoin(branches, eq(branches.id, branchEmployees.branchId))
      .where(
        and(
          eq(branchEmployees.userId, actor.id),
          eq(branchEmployees.employeeStatus, 'ACTIVE'),
          eq(branches.status, 'ACTIVE'),
        ),
      )
      .orderBy(asc(branches.code));

    if (assignedRows.length === 0) {
      throw new ForbiddenException({
        error: PosErrorCode.BranchAccessDenied,
        message: 'You are not assigned as an active employee of any active cinema branch.',
      });
    }

    if (requestedBranchId) {
      const matched = assignedRows.find((row) => row.branchId === requestedBranchId);
      if (!matched) {
        await this.branchAccessService.verifyUserBranchAccess(actor.id, requestedBranchId, db);
        throw new ForbiddenException({
          error: PosErrorCode.BranchAccessDenied,
          message: 'Cross-branch POS access is prohibited.',
        });
      }
      return {
        ...matched,
        isSuperAdmin: false,
      };
    }

    return {
      ...assignedRows[0]!,
      isSuperAdmin: false,
    };
  }

  async verifyEmployeeAccessToTargetBranch(
    actor: AuthenticatedUserContext,
    targetBranchId: string,
    executor?: DbExecutor,
  ): Promise<ResolvedPosBranchContext> {
    return this.resolveEmployeeBranchContext(actor, targetBranchId, executor);
  }

  async assertTerminalInBranch(
    executor: DbExecutor,
    terminalId: string,
    branchId: string,
    requireActive = true,
  ) {
    const [terminal] = await executor
      .select()
      .from(posTerminals)
      .where(eq(posTerminals.id, terminalId))
      .limit(1);

    if (!terminal) {
      throw new NotFoundException({
        error: PosErrorCode.TerminalNotFound,
        message: 'POS terminal was not found.',
      });
    }

    if (terminal.branchId !== branchId) {
      throw new ForbiddenException({
        error: PosErrorCode.TerminalBranchMismatch,
        message: 'POS terminal belongs to a different cinema branch.',
      });
    }

    if (requireActive && !terminal.isActive) {
      throw new BadRequestException({
        error: PosErrorCode.TerminalInactive,
        message: `POS terminal ${terminal.terminalCode} is currently inactive.`,
      });
    }

    return terminal;
  }

  async getRequiredOpenShiftWithinTx(
    executor: DbExecutor,
    employeeId: string,
    branchId: string,
    terminalId?: string,
  ) {
    const [openShift] = await executor
      .select()
      .from(cashierShifts)
      .where(
        and(
          eq(cashierShifts.employeeId, employeeId),
          eq(cashierShifts.branchId, branchId),
          eq(cashierShifts.status, 'OPEN'),
        ),
      )
      .for('update')
      .limit(1);

    if (!openShift) {
      throw new ConflictException({
        error: PosErrorCode.ShiftRequired,
        message: 'An open cashier shift is required before performing counter sales.',
      });
    }

    if (terminalId && openShift.terminalId !== terminalId) {
      throw new ConflictException({
        error: PosErrorCode.TerminalBranchMismatch,
        message:
          'Selected POS terminal does not match your currently active open cashier shift terminal.',
      });
    }

    return openShift;
  }

  async loadUserDisplayName(executor: DbExecutor, userId: string): Promise<string | null> {
    const [row] = await executor
      .select({
        displayName: userProfiles.displayName,
        firstName: userProfiles.firstName,
        lastName: userProfiles.lastName,
        email: users.email,
      })
      .from(users)
      .leftJoin(userProfiles, eq(userProfiles.userId, users.id))
      .where(eq(users.id, userId))
      .limit(1);

    if (!row) return null;
    if (row.displayName) return row.displayName;
    const full = `${row.firstName ?? ''} ${row.lastName ?? ''}`.trim();
    return full || row.email;
  }
}
