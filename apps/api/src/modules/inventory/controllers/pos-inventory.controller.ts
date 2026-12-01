import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
} from '@nestjs/common';
import { PermissionCode, RoleCode } from '@scenovix/shared';

import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import { Permissions } from '../../../common/decorators/permissions.decorator';
import { Roles } from '../../../common/decorators/roles.decorator';
import type {
  AuthenticatedUserContext,
  RequestWithAuth,
} from '../../../common/interfaces/request-context.interface';
import { CreateSeatHoldDto } from '../dto/inventory.dto';
import { SeatAvailabilityService } from '../seat-availability.service';
import { SeatHoldService } from '../seat-hold.service';

@Roles(
  RoleCode.SuperAdmin,
  RoleCode.BranchManager,
  RoleCode.BranchSupervisor,
  RoleCode.Cashier,
  RoleCode.TicketOperator,
)
@Controller('pos')
export class PosInventoryController {
  constructor(
    private readonly seatAvailabilityService: SeatAvailabilityService,
    private readonly seatHoldService: SeatHoldService,
  ) {}

  @Permissions(PermissionCode.SeatingView)
  @Get('showtimes/:showtimeId/seats')
  async getPosShowtimeSeats(
    @Param('showtimeId', new ParseUUIDPipe()) showtimeId: string,
    @CurrentUser() actor: AuthenticatedUserContext,
  ) {
    if (!actor.roles.includes(RoleCode.SuperAdmin)) {
      await this.seatHoldService.assertEmployeeShowtimeBranchAccess(showtimeId, actor.id);
    }
    const data = await this.seatAvailabilityService.getOperationalShowtimeSeatMap(showtimeId);
    return {
      success: true,
      data,
    };
  }

  @Permissions(PermissionCode.TicketSell)
  @Post('showtimes/:showtimeId/holds')
  async createPosHold(
    @Param('showtimeId', new ParseUUIDPipe()) showtimeId: string,
    @Body() dto: CreateSeatHoldDto,
    @Headers('idempotency-key') headerKey: string | undefined,
    @CurrentUser() actor: AuthenticatedUserContext,
    @Req() req: RequestWithAuth,
  ) {
    const data = await this.seatHoldService.createPosHold(
      showtimeId,
      dto.seatIds,
      actor,
      headerKey?.trim() || dto.idempotencyKey,
      {
        ipAddress: req.ip,
        userAgent: req.get('user-agent'),
      },
    );
    return {
      success: true,
      data,
    };
  }

  @Permissions(PermissionCode.SeatingView)
  @Get('holds/:holdId')
  async getPosHold(
    @Param('holdId', new ParseUUIDPipe()) holdId: string,
    @CurrentUser() actor: AuthenticatedUserContext,
  ) {
    const isSuperAdmin = actor.roles.includes(RoleCode.SuperAdmin);
    const data = await this.seatHoldService.getHoldById(holdId, actor, 'POS', isSuperAdmin);
    return {
      success: true,
      data,
    };
  }

  @Permissions(PermissionCode.TicketSell)
  @Delete('holds/:holdId')
  @HttpCode(HttpStatus.OK)
  async releasePosHold(
    @Param('holdId', new ParseUUIDPipe()) holdId: string,
    @Headers('idempotency-key') headerKey: string | undefined,
    @CurrentUser() actor: AuthenticatedUserContext,
    @Req() req: RequestWithAuth,
  ) {
    const isSuperAdmin = actor.roles.includes(RoleCode.SuperAdmin);
    const data = await this.seatHoldService.releaseHold(
      holdId,
      actor,
      'POS',
      isSuperAdmin,
      headerKey?.trim(),
      {
        ipAddress: req.ip,
        userAgent: req.get('user-agent'),
      },
    );
    return {
      success: true,
      data,
    };
  }
}
