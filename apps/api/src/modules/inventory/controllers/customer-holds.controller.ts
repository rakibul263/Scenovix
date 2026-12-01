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
import { RateLimit } from '../../../common/decorators/rate-limit.decorator';
import { Roles } from '../../../common/decorators/roles.decorator';
import type {
  AuthenticatedUserContext,
  RequestWithAuth,
} from '../../../common/interfaces/request-context.interface';
import { CreateSeatHoldDto, ExtendSeatHoldDto } from '../dto/inventory.dto';
import { SeatHoldService } from '../seat-hold.service';

@Roles(RoleCode.Customer)
@Controller('customer')
export class CustomerHoldsController {
  constructor(private readonly seatHoldService: SeatHoldService) {}

  @Permissions(PermissionCode.SeatingView)
  @Get('showtimes/:showtimeId/holds/current')
  async getCurrentCustomerShowtimeHold(
    @Param('showtimeId', new ParseUUIDPipe()) showtimeId: string,
    @CurrentUser() actor: AuthenticatedUserContext,
  ) {
    const data = await this.seatHoldService.getActiveHoldForCustomerShowtime(showtimeId, actor);
    return {
      success: true,
      data,
    };
  }

  @Permissions(PermissionCode.BookingCreate)
  @RateLimit({ limit: 45, ttlSeconds: 60 })
  @Post('showtimes/:showtimeId/holds')
  async createCustomerHold(
    @Param('showtimeId', new ParseUUIDPipe()) showtimeId: string,
    @Body() dto: CreateSeatHoldDto,
    @Headers('idempotency-key') headerKey: string | undefined,
    @CurrentUser() actor: AuthenticatedUserContext,
    @Req() req: RequestWithAuth,
  ) {
    const data = await this.seatHoldService.createCustomerHold(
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

  @Permissions(PermissionCode.BookingCreate)
  @Delete('showtimes/:showtimeId/holds')
  @HttpCode(HttpStatus.OK)
  async releaseAllCustomerShowtimeHolds(
    @Param('showtimeId', new ParseUUIDPipe()) showtimeId: string,
    @CurrentUser() actor: AuthenticatedUserContext,
    @Req() req: RequestWithAuth,
  ) {
    const data = await this.seatHoldService.releaseAllUserHoldsForShowtime(
      showtimeId,
      actor,
      'ONLINE',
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
  async getCustomerHold(
    @Param('holdId', new ParseUUIDPipe()) holdId: string,
    @CurrentUser() actor: AuthenticatedUserContext,
  ) {
    const data = await this.seatHoldService.getHoldById(holdId, actor, 'ONLINE', false);
    return {
      success: true,
      data,
    };
  }

  @Permissions(PermissionCode.BookingCreate)
  @Delete('holds/:holdId')
  @HttpCode(HttpStatus.OK)
  async releaseCustomerHold(
    @Param('holdId', new ParseUUIDPipe()) holdId: string,
    @Headers('idempotency-key') headerKey: string | undefined,
    @CurrentUser() actor: AuthenticatedUserContext,
    @Req() req: RequestWithAuth,
  ) {
    const data = await this.seatHoldService.releaseHold(
      holdId,
      actor,
      'ONLINE',
      false,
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

  @Permissions(PermissionCode.BookingCreate)
  @Post('holds/:holdId/extend')
  @HttpCode(HttpStatus.OK)
  async extendCustomerHold(
    @Param('holdId', new ParseUUIDPipe()) holdId: string,
    @Body() dto: ExtendSeatHoldDto,
    @Headers('idempotency-key') headerKey: string | undefined,
    @CurrentUser() actor: AuthenticatedUserContext,
    @Req() req: RequestWithAuth,
  ) {
    const data = await this.seatHoldService.extendCustomerHold(
      holdId,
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
}
