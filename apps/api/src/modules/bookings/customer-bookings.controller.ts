import {
  Body,
  Controller,
  Get,
  Headers,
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
import { RateLimit } from '../../common/decorators/rate-limit.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import type {
  AuthenticatedUserContext,
  RequestWithAuth,
} from '../../common/interfaces/request-context.interface';
import { BookingsService } from './bookings.service';
import {
  CancelBookingDto,
  CreateBookingFromHoldDto,
  ListCustomerBookingsQueryDto,
  QuoteBookingPriceDto,
} from './dto/bookings.dto';

@Roles(RoleCode.Customer)
@Controller('customer/bookings')
export class CustomerBookingsController {
  constructor(private readonly bookingsService: BookingsService) {}

  @Permissions(PermissionCode.BookingCreate)
  @RateLimit({ limit: 30, ttlSeconds: 60 })
  @HttpCode(HttpStatus.OK)
  @Post('quote')
  async quoteBookingPrice(
    @Body() dto: QuoteBookingPriceDto,
    @CurrentUser() actor: AuthenticatedUserContext,
  ) {
    const data = await this.bookingsService.quoteBookingPrice(dto, actor);
    return {
      success: true,
      data,
    };
  }

  @Permissions(PermissionCode.BookingCreate)
  @RateLimit({ limit: 20, ttlSeconds: 60 })
  @Post()
  async createBookingFromHold(
    @Body() dto: CreateBookingFromHoldDto,
    @Headers('idempotency-key') idempotencyKey: string | undefined,
    @CurrentUser() actor: AuthenticatedUserContext,
    @Req() req: RequestWithAuth,
  ) {
    const data = await this.bookingsService.createBookingFromHold(dto, actor, idempotencyKey, {
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });
    return {
      success: true,
      data,
    };
  }

  @Permissions(PermissionCode.BookingView)
  @Get()
  async listMyBookings(
    @Query() query: ListCustomerBookingsQueryDto,
    @CurrentUser() actor: AuthenticatedUserContext,
  ) {
    const data = await this.bookingsService.listCustomerBookings(actor.id, query);
    return {
      success: true,
      data,
    };
  }

  @Permissions(PermissionCode.BookingView)
  @Get(':bookingId')
  async getMyBookingDetail(
    @Param('bookingId', new ParseUUIDPipe()) bookingId: string,
    @CurrentUser() actor: AuthenticatedUserContext,
  ) {
    const data = await this.bookingsService.getCustomerBookingDetail(bookingId, actor.id);
    return {
      success: true,
      data,
    };
  }

  @Permissions(PermissionCode.BookingCancel)
  @RateLimit({ limit: 15, ttlSeconds: 60 })
  @HttpCode(HttpStatus.OK)
  @Post(':bookingId/cancel')
  async cancelUnpaidBooking(
    @Param('bookingId', new ParseUUIDPipe()) bookingId: string,
    @Body() dto: CancelBookingDto,
    @CurrentUser() actor: AuthenticatedUserContext,
    @Req() req: RequestWithAuth,
  ) {
    const data = await this.bookingsService.cancelUnpaidBooking(bookingId, actor, dto.reason, {
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });
    return {
      success: true,
      data,
    };
  }
}
