import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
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
import {
  ApproveCashierShiftDto,
  CloseCashierShiftDto,
  CreateCashAdjustmentDto,
  ListPosShiftsQueryDto,
  OpenCashierShiftDto,
  OptionalBranchQueryDto,
} from './dto/pos.dto';
import { PosShiftsService } from './pos-shifts.service';

@Roles(
  RoleCode.SuperAdmin,
  RoleCode.BranchManager,
  RoleCode.BranchSupervisor,
  RoleCode.Cashier,
  RoleCode.TicketOperator,
)
@Controller('pos/shifts')
export class PosShiftsController {
  constructor(private readonly shiftsService: PosShiftsService) {}

  @Permissions(PermissionCode.PosShiftsView)
  @Get('active')
  async getActiveShift(
    @Query() query: OptionalBranchQueryDto,
    @CurrentUser() actor: AuthenticatedUserContext,
  ) {
    const data = await this.shiftsService.getActiveShiftForActor(actor, query.branchId);
    return {
      success: true,
      data,
    };
  }

  @Permissions(PermissionCode.PosShiftsView)
  @Get()
  async listShifts(
    @Query() query: ListPosShiftsQueryDto,
    @CurrentUser() actor: AuthenticatedUserContext,
  ) {
    const data = await this.shiftsService.listShifts(actor, query);
    return {
      success: true,
      data,
    };
  }

  @Permissions(PermissionCode.PosShiftsOpen)
  @Post('open')
  async openShift(
    @Body() dto: OpenCashierShiftDto,
    @CurrentUser() actor: AuthenticatedUserContext,
    @Req() req: RequestWithAuth,
  ) {
    const data = await this.shiftsService.openShift(actor, dto, { ipAddress: req.ip });
    return {
      success: true,
      data,
    };
  }

  @Permissions(PermissionCode.PosShiftsView)
  @Get(':shiftId')
  async getShiftDetail(
    @Param('shiftId', new ParseUUIDPipe()) shiftId: string,
    @CurrentUser() actor: AuthenticatedUserContext,
  ) {
    const data = await this.shiftsService.getShiftDetailForActor(actor, shiftId);
    return {
      success: true,
      data,
    };
  }

  @Permissions(PermissionCode.PosShiftsOpen)
  @Post(':shiftId/adjustments')
  async addCashAdjustment(
    @Param('shiftId', new ParseUUIDPipe()) shiftId: string,
    @Body() dto: CreateCashAdjustmentDto,
    @CurrentUser() actor: AuthenticatedUserContext,
    @Req() req: RequestWithAuth,
  ) {
    const data = await this.shiftsService.createCashAdjustment(actor, shiftId, dto, {
      ipAddress: req.ip,
    });
    return {
      success: true,
      data,
    };
  }

  @Permissions(PermissionCode.PosShiftsClose)
  @Post(':shiftId/close')
  @HttpCode(HttpStatus.OK)
  async closeShift(
    @Param('shiftId', new ParseUUIDPipe()) shiftId: string,
    @Body() dto: CloseCashierShiftDto,
    @CurrentUser() actor: AuthenticatedUserContext,
    @Req() req: RequestWithAuth,
  ) {
    const data = await this.shiftsService.closeShift(actor, shiftId, dto, { ipAddress: req.ip });
    return {
      success: true,
      data,
    };
  }

  @Permissions(PermissionCode.PosShiftsApprove)
  @Post(':shiftId/approve')
  @HttpCode(HttpStatus.OK)
  async approveShift(
    @Param('shiftId', new ParseUUIDPipe()) shiftId: string,
    @Body() dto: ApproveCashierShiftDto,
    @CurrentUser() actor: AuthenticatedUserContext,
    @Req() req: RequestWithAuth,
  ) {
    const data = await this.shiftsService.approveShift(actor, shiftId, dto, { ipAddress: req.ip });
    return {
      success: true,
      data,
    };
  }
}
