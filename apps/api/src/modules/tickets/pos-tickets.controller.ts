import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  Req,
} from '@nestjs/common';
import { PermissionCode, RoleCode } from '@scenovix/shared';

import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Permissions } from '../../common/decorators/permissions.decorator';
import { RateLimit } from '../../common/decorators/rate-limit.decorator';
import { RequireBranchAccess } from '../../common/decorators/require-branch-access.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import type {
  AuthenticatedUserContext,
  RequestWithAuth,
} from '../../common/interfaces/request-context.interface';
import {
  ListTicketScanLogsQueryDto,
  LookupPosTicketsQueryDto,
  UpdateBranchEntryPolicyDto,
  VerifyTicketManualDto,
  VerifyTicketQrDto,
  VoidTicketDto,
} from './dto/tickets.dto';
import { TicketVerificationService } from './ticket-verification.service';

@Roles(
  RoleCode.SuperAdmin,
  RoleCode.BranchManager,
  RoleCode.BranchSupervisor,
  RoleCode.Cashier,
  RoleCode.TicketOperator,
)
@Controller('pos/tickets')
export class PosTicketsController {
  constructor(private readonly verificationService: TicketVerificationService) {}

  @RequireBranchAccess({ source: 'body', param: 'branchId', required: false })
  @Permissions(PermissionCode.TicketScan)
  @RateLimit({ limit: 120, ttlSeconds: 60 })
  @HttpCode(HttpStatus.OK)
  @Post('verify')
  async verifyQr(
    @Body() dto: VerifyTicketQrDto,
    @CurrentUser() actor: AuthenticatedUserContext,
    @Req() req: RequestWithAuth,
  ) {
    const data = await this.verificationService.verifyAndCheckInByQr(dto, actor, {
      ipAddress: req.ip ?? null,
      userAgent: req.get('user-agent') ?? null,
    });
    return {
      success: true,
      data,
    };
  }

  @RequireBranchAccess({ source: 'body', param: 'branchId', required: false })
  @Permissions(PermissionCode.TicketScan)
  @RateLimit({ limit: 60, ttlSeconds: 60 })
  @HttpCode(HttpStatus.OK)
  @Post('verify-manual')
  async verifyManual(
    @Body() dto: VerifyTicketManualDto,
    @CurrentUser() actor: AuthenticatedUserContext,
    @Req() req: RequestWithAuth,
  ) {
    const data = await this.verificationService.verifyAndCheckInByManual(dto, actor, {
      ipAddress: req.ip ?? null,
      userAgent: req.get('user-agent') ?? null,
    });
    return {
      success: true,
      data,
    };
  }

  @RequireBranchAccess({ source: 'query', param: 'branchId', required: false })
  @Permissions(PermissionCode.TicketView)
  @Get('lookup')
  async lookupTickets(
    @Query() query: LookupPosTicketsQueryDto,
    @CurrentUser() actor: AuthenticatedUserContext,
  ) {
    const data = await this.verificationService.lookupBranchTickets(query, actor);
    return {
      success: true,
      data,
    };
  }

  @RequireBranchAccess({ source: 'query', param: 'branchId', required: false })
  @Permissions(PermissionCode.TicketHistoryView)
  @Get('scan-logs')
  async listScanLogs(
    @Query() query: ListTicketScanLogsQueryDto,
    @CurrentUser() actor: AuthenticatedUserContext,
  ) {
    const data = await this.verificationService.listBranchScanLogs(query, actor);
    return {
      success: true,
      data,
    };
  }

  @RequireBranchAccess({ required: false })
  @Permissions(PermissionCode.TicketVoid)
  @HttpCode(HttpStatus.OK)
  @Post(':ticketId/void')
  async voidTicket(
    @Param('ticketId', ParseUUIDPipe) ticketId: string,
    @Body() dto: VoidTicketDto,
    @CurrentUser() actor: AuthenticatedUserContext,
    @Req() req: RequestWithAuth,
  ) {
    const data = await this.verificationService.voidTicket(ticketId, dto, actor, {
      ipAddress: req.ip ?? null,
      userAgent: req.get('user-agent') ?? null,
    });
    return {
      success: true,
      data,
    };
  }

  @RequireBranchAccess({ source: 'params', param: 'branchId', required: true })
  @Permissions(PermissionCode.SettingsView)
  @Get('entry-policy/:branchId')
  async getEntryPolicy(
    @Param('branchId', ParseUUIDPipe) branchId: string,
    @CurrentUser() actor: AuthenticatedUserContext,
  ) {
    const data = await this.verificationService.getBranchEntryPolicy(branchId, actor);
    return {
      success: true,
      data,
    };
  }

  @RequireBranchAccess({ source: 'params', param: 'branchId', required: true })
  @Permissions(PermissionCode.SettingsManage)
  @Put('entry-policy/:branchId')
  async updateEntryPolicy(
    @Param('branchId', ParseUUIDPipe) branchId: string,
    @Body() dto: UpdateBranchEntryPolicyDto,
    @CurrentUser() actor: AuthenticatedUserContext,
    @Req() req: RequestWithAuth,
  ) {
    const data = await this.verificationService.updateBranchEntryPolicy(branchId, dto, actor, {
      ipAddress: req.ip ?? null,
      userAgent: req.get('user-agent') ?? null,
    });
    return {
      success: true,
      data,
    };
  }
}
