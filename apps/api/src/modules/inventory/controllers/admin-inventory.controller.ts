import {
  Body,
  Controller,
  Get,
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
import { BlockSeatsDto, UnblockSeatsDto } from '../dto/inventory.dto';
import { HoldExpirationService } from '../hold-expiration.service';
import { InventoryInitializationService } from '../inventory-initialization.service';
import { SeatAvailabilityService } from '../seat-availability.service';
import { SeatHoldService } from '../seat-hold.service';

@Roles(RoleCode.SuperAdmin, RoleCode.BranchManager)
@Controller('admin/showtimes')
export class AdminInventoryController {
  constructor(
    private readonly initializationService: InventoryInitializationService,
    private readonly seatAvailabilityService: SeatAvailabilityService,
    private readonly seatHoldService: SeatHoldService,
    private readonly holdExpirationService: HoldExpirationService,
  ) {}

  @Permissions(PermissionCode.ShowtimeManage)
  @Post(':showtimeId/inventory/initialize')
  @HttpCode(HttpStatus.OK)
  async initializeShowtimeInventory(
    @Param('showtimeId', new ParseUUIDPipe()) showtimeId: string,
    @CurrentUser() actor: AuthenticatedUserContext,
    @Req() req: RequestWithAuth,
  ) {
    if (!actor.roles.includes(RoleCode.SuperAdmin)) {
      await this.seatHoldService.assertEmployeeShowtimeBranchAccess(showtimeId, actor.id);
    }

    const data = await this.initializationService.initializeForShowtime(showtimeId, actor.id, {
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });
    return {
      success: true,
      data,
    };
  }

  @Permissions(PermissionCode.SeatingView)
  @Get(':showtimeId/inventory')
  async getAdminInventory(
    @Param('showtimeId', new ParseUUIDPipe()) showtimeId: string,
    @CurrentUser() actor: AuthenticatedUserContext,
  ) {
    if (!actor.roles.includes(RoleCode.SuperAdmin)) {
      await this.seatHoldService.assertEmployeeShowtimeBranchAccess(showtimeId, actor.id);
    }

    const data = await this.seatAvailabilityService.getAdminInventoryDetails(showtimeId);
    return {
      success: true,
      data,
    };
  }

  @Permissions(PermissionCode.SeatingManage)
  @Post(':showtimeId/seats/block')
  @HttpCode(HttpStatus.OK)
  async blockSeats(
    @Param('showtimeId', new ParseUUIDPipe()) showtimeId: string,
    @Body() dto: BlockSeatsDto,
    @CurrentUser() actor: AuthenticatedUserContext,
    @Req() req: RequestWithAuth,
  ) {
    const isSuperAdmin = actor.roles.includes(RoleCode.SuperAdmin);
    const data = await this.seatHoldService.blockSeats(
      showtimeId,
      {
        seatIds: dto.seatIds,
        reason: dto.reason,
        targetState: dto.targetState ?? 'BLOCKED',
        overrideActiveHold: Boolean(dto.overrideActiveHold),
      },
      actor,
      isSuperAdmin,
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

  @Permissions(PermissionCode.SeatingManage)
  @Post(':showtimeId/seats/unblock')
  @HttpCode(HttpStatus.OK)
  async unblockSeats(
    @Param('showtimeId', new ParseUUIDPipe()) showtimeId: string,
    @Body() dto: UnblockSeatsDto,
    @CurrentUser() actor: AuthenticatedUserContext,
    @Req() req: RequestWithAuth,
  ) {
    const isSuperAdmin = actor.roles.includes(RoleCode.SuperAdmin);
    const data = await this.seatHoldService.unblockSeats(
      showtimeId,
      {
        seatIds: dto.seatIds,
        reason: dto.reason,
      },
      actor,
      isSuperAdmin,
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

  @Permissions(PermissionCode.ShowtimeManage)
  @Post('holds/expire')
  @HttpCode(HttpStatus.OK)
  async runExpirationSweep() {
    const data = await this.holdExpirationService.expireOverdueHolds();
    return {
      success: true,
      data,
    };
  }
}
