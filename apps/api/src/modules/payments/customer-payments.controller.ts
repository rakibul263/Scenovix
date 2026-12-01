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
import { InitiatePaymentDto, RequestRefundDto, VerifyPaymentReturnDto } from './dto/payments.dto';
import { PaymentService } from './payment.service';

@Roles(RoleCode.Customer)
@Controller('customer')
export class CustomerPaymentsController {
  constructor(private readonly paymentService: PaymentService) {}

  @Permissions(PermissionCode.BookingCreate)
  @Get('checkout-options')
  getCheckoutOptions() {
    return {
      success: true,
      data: this.paymentService.getCheckoutOptions(),
    };
  }

  @Permissions(PermissionCode.BookingCreate)
  @RateLimit({ limit: 20, ttlSeconds: 60 })
  @Post('bookings/:bookingId/payment')
  async initiatePayment(
    @Param('bookingId', new ParseUUIDPipe()) bookingId: string,
    @Body() dto: InitiatePaymentDto,
    @Headers('idempotency-key') idempotencyKey: string | undefined,
    @CurrentUser() actor: AuthenticatedUserContext,
    @Req() req: RequestWithAuth,
  ) {
    const data = await this.paymentService.initiatePayment(bookingId, dto, actor, idempotencyKey, {
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });
    return {
      success: true,
      data,
    };
  }

  @Permissions(PermissionCode.BookingView)
  @RateLimit({ limit: 30, ttlSeconds: 60 })
  @HttpCode(HttpStatus.OK)
  @Post('bookings/:bookingId/payment/verify')
  async verifyPaymentReturn(
    @Param('bookingId', new ParseUUIDPipe()) bookingId: string,
    @Body() dto: VerifyPaymentReturnDto,
    @CurrentUser() actor: AuthenticatedUserContext,
    @Req() req: RequestWithAuth,
  ) {
    const data = await this.paymentService.verifyBookingPayment(bookingId, dto, actor, {
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });
    return {
      success: true,
      data,
    };
  }

  @Permissions(PermissionCode.BookingView)
  @Get('bookings/:bookingId/payment-status')
  async getBookingPaymentStatus(
    @Param('bookingId', new ParseUUIDPipe()) bookingId: string,
    @CurrentUser() actor: AuthenticatedUserContext,
  ) {
    const data = await this.paymentService.getBookingPaymentStatus(bookingId, actor.id);
    return {
      success: true,
      data,
    };
  }

  @Permissions(PermissionCode.BookingCancel)
  @RateLimit({ limit: 10, ttlSeconds: 60 })
  @Post('bookings/:bookingId/refunds')
  async requestCustomerRefund(
    @Param('bookingId', new ParseUUIDPipe()) bookingId: string,
    @Body() dto: RequestRefundDto,
    @Headers('idempotency-key') idempotencyKey: string | undefined,
    @CurrentUser() actor: AuthenticatedUserContext,
    @Req() req: RequestWithAuth,
  ) {
    const data = await this.paymentService.requestRefund(bookingId, dto, actor, idempotencyKey, {
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });
    return {
      success: true,
      data,
    };
  }
}
