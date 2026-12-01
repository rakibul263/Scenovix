import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import { PermissionCode, RoleCode } from '@scenovix/shared';

import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Permissions } from '../../common/decorators/permissions.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import type {
  AuthenticatedUserContext,
  RequestWithAuth,
} from '../../common/interfaces/request-context.interface';
import { CreatePosTerminalDto, OptionalBranchQueryDto, UpdatePosTerminalDto } from './dto/pos.dto';
import { PosTerminalsService } from './pos-terminals.service';

@Roles(
  RoleCode.SuperAdmin,
  RoleCode.BranchManager,
  RoleCode.BranchSupervisor,
  RoleCode.Cashier,
  RoleCode.TicketOperator,
)
@Controller('pos/terminals')
export class PosTerminalsController {
  constructor(private readonly terminalsService: PosTerminalsService) {}

  @Permissions(PermissionCode.PosTerminalsView)
  @Get()
  async listTerminals(
    @Query() query: OptionalBranchQueryDto,
    @CurrentUser() actor: AuthenticatedUserContext,
  ) {
    const data = await this.terminalsService.listBranchTerminals(actor, query.branchId);
    return {
      success: true,
      data,
    };
  }

  @Permissions(PermissionCode.PosTerminalsManage)
  @Post()
  async createTerminal(
    @Body() dto: CreatePosTerminalDto,
    @CurrentUser() actor: AuthenticatedUserContext,
    @Req() req: RequestWithAuth,
  ) {
    const data = await this.terminalsService.createTerminal(actor, dto, { ipAddress: req.ip });
    return {
      success: true,
      data,
    };
  }

  @Permissions(PermissionCode.PosTerminalsManage)
  @Patch(':terminalId')
  async updateTerminal(
    @Param('terminalId', new ParseUUIDPipe()) terminalId: string,
    @Body() dto: UpdatePosTerminalDto,
    @CurrentUser() actor: AuthenticatedUserContext,
    @Req() req: RequestWithAuth,
  ) {
    const data = await this.terminalsService.updateTerminal(actor, terminalId, dto, {
      ipAddress: req.ip,
    });
    return {
      success: true,
      data,
    };
  }

  @Permissions(PermissionCode.PosTerminalsView)
  @Post(':terminalId/heartbeat')
  @HttpCode(HttpStatus.OK)
  async heartbeat(
    @Param('terminalId', new ParseUUIDPipe()) terminalId: string,
    @CurrentUser() actor: AuthenticatedUserContext,
  ) {
    await this.terminalsService.touchHeartbeat(actor, terminalId);
    return {
      success: true,
      data: { ok: true },
    };
  }
}
