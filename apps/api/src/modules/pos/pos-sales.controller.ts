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
import { Roles } from '../../common/decorators/roles.decorator';
import type {
  AuthenticatedUserContext,
  RequestWithAuth,
} from '../../common/interfaces/request-context.interface';
import { CancelBookingDto } from '../bookings/dto/bookings.dto';
import { RequestRefundDto, VerifyPaymentReturnDto } from '../payments/dto/payments.dto';
import {
  CreatePosSaleDto,
  ListPosSalesQueryDto,
  ListPosShowtimesQueryDto,
  OptionalBranchQueryDto,
  QuotePosSaleDto,
} from './dto/pos.dto';
import { PosSalesService } from './pos-sales.service';

@Roles(
  RoleCode.SuperAdmin,
  RoleCode.BranchManager,
  RoleCode.BranchSupervisor,
  RoleCode.Cashier,
  RoleCode.TicketOperator,
)
@Controller('pos')
export class PosSalesController {
  constructor(private readonly posSalesService: PosSalesService) {}

  @Permissions(PermissionCode.PosDashboardView)
  @Get('dashboard')
  async getDashboard(
    @Query() query: OptionalBranchQueryDto,
    @CurrentUser() actor: AuthenticatedUserContext,
  ) {
    const data = await this.posSalesService.getDashboardSummary(actor, query.branchId);
    return {
      success: true,
      data,
    };
  }

  @Permissions(PermissionCode.SeatingView)
  @Get('showtimes')
  async listShowtimes(
    @Query() query: ListPosShowtimesQueryDto,
    @CurrentUser() actor: AuthenticatedUserContext,
  ) {
    const data = await this.posSalesService.listBranchShowtimes(actor, query);
    return {
      success: true,
      data,
    };
  }

  @Permissions(PermissionCode.PosSalesCreate)
  @Post('sales/quote')
  @HttpCode(HttpStatus.OK)
  async quoteSale(@Body() dto: QuotePosSaleDto, @CurrentUser() actor: AuthenticatedUserContext) {
    const data = await this.posSalesService.quotePosSale(actor, dto);
    return {
      success: true,
      data,
    };
  }

  @Permissions(PermissionCode.PosSalesCreate)
  @Post('sales')
  async createSale(
    @Body() dto: CreatePosSaleDto,
    @Headers('idempotency-key') headerIdempotencyKey: string | undefined,
    @CurrentUser() actor: AuthenticatedUserContext,
    @Req() req: RequestWithAuth,
  ) {
    const data = await this.posSalesService.createPosSale(actor, dto, headerIdempotencyKey, {
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });
    return {
      success: true,
      data,
    };
  }

  @Permissions(PermissionCode.PosSalesCreate)
  @Post('sales/:bookingId/verify-payment')
  @HttpCode(HttpStatus.OK)
  async verifySalePayment(
    @Param('bookingId', new ParseUUIDPipe()) bookingId: string,
    @Body() dto: VerifyPaymentReturnDto,
    @CurrentUser() actor: AuthenticatedUserContext,
    @Req() req: RequestWithAuth,
  ) {
    const data = await this.posSalesService.verifyPosSalePayment(actor, bookingId, dto, {
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });
    return {
      success: true,
      data,
    };
  }

  @Permissions(PermissionCode.PosSalesView)
  @Get('sales')
  async listSales(
    @Query() query: ListPosSalesQueryDto,
    @CurrentUser() actor: AuthenticatedUserContext,
  ) {
    const data = await this.posSalesService.listSales(actor, query);
    return {
      success: true,
      data,
    };
  }

  @Permissions(PermissionCode.PosSalesView)
  @Get('sales/:bookingId')
  async getSaleDetail(
    @Param('bookingId', new ParseUUIDPipe()) bookingId: string,
    @CurrentUser() actor: AuthenticatedUserContext,
  ) {
    const data = await this.posSalesService.getSaleDetail(actor, bookingId);
    return {
      success: true,
      data,
    };
  }

  @Permissions(PermissionCode.PosSalesCancel)
  @Post('sales/:bookingId/cancel')
  @HttpCode(HttpStatus.OK)
  async cancelPendingSale(
    @Param('bookingId', new ParseUUIDPipe()) bookingId: string,
    @Body() dto: CancelBookingDto,
    @CurrentUser() actor: AuthenticatedUserContext,
    @Req() req: RequestWithAuth,
  ) {
    const data = await this.posSalesService.cancelPendingSale(actor, bookingId, dto.reason, {
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });
    return {
      success: true,
      data,
    };
  }

  @Permissions(PermissionCode.PosRefundsCreate)
  @Post('sales/:bookingId/refund')
  async refundSale(
    @Param('bookingId', new ParseUUIDPipe()) bookingId: string,
    @Body() dto: RequestRefundDto,
    @Headers('idempotency-key') headerIdempotencyKey: string | undefined,
    @CurrentUser() actor: AuthenticatedUserContext,
    @Req() req: RequestWithAuth,
  ) {
    const data = await this.posSalesService.refundSale(
      actor,
      bookingId,
      dto,
      headerIdempotencyKey,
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
