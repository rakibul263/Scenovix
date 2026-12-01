import {
  BadRequestException,
  type CanActivate,
  type ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { RoleCode } from '@scenovix/shared';

import { AuditService } from '../../modules/audit/audit.service';
import { BranchAccessService } from '../../modules/branch-access/branch-access.service';
import {
  BRANCH_ACCESS_KEY,
  type BranchAccessOptions,
} from '../decorators/require-branch-access.decorator';
import type { RequestWithAuth } from '../interfaces/request-context.interface';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

@Injectable()
export class BranchAccessGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly branchAccessService: BranchAccessService,
    private readonly auditService: AuditService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const options = this.reflector.getAllAndOverride<Required<BranchAccessOptions>>(
      BRANCH_ACCESS_KEY,
      [context.getHandler(), context.getClass()],
    );

    if (!options) {
      return true;
    }

    const request = context.switchToHttp().getRequest<RequestWithAuth>();
    const user = request.user;

    if (!user) {
      throw new ForbiddenException('Authentication is required for branch access.');
    }

    if (user.roles.includes(RoleCode.Customer) && !user.roles.includes(RoleCode.SuperAdmin)) {
      throw new ForbiddenException('Customers cannot access branch operational resources.');
    }

    const rawBranchId = this.extractBranchId(request, options);
    if (!rawBranchId) {
      if (options.required) {
        throw new BadRequestException(`Missing branch identifier (${options.param}).`);
      }
      return true;
    }

    if (!UUID_REGEX.test(rawBranchId)) {
      throw new BadRequestException(`Invalid branch identifier (${options.param}).`);
    }

    const allowed = await this.branchAccessService.verifyUserBranchAccess(user.id, rawBranchId);
    if (!allowed) {
      await this.auditService.record({
        actorUserId: user.id,
        branchId: rawBranchId,
        action: 'UNAUTHORIZED_BRANCH_ACCESS_ATTEMPT',
        resourceType: 'branch',
        resourceId: rawBranchId,
        afterState: {
          path: request.url,
          method: request.method,
        },
        ipAddress: request.ip,
        userAgent: request.get('user-agent'),
      });

      throw new ForbiddenException('You are not authorized to access this branch.');
    }

    request.branchId = rawBranchId;
    return true;
  }

  private extractBranchId(
    request: RequestWithAuth,
    options: Required<BranchAccessOptions>,
  ): string | undefined {
    const sourceRecord =
      options.source === 'query'
        ? (request.query as Record<string, unknown>)
        : options.source === 'body'
          ? (request.body as Record<string, unknown> | undefined)
          : (request.params as Record<string, unknown>);

    const value = sourceRecord?.[options.param];
    return typeof value === 'string' && value.trim().length > 0 ? value.trim() : undefined;
  }
}
