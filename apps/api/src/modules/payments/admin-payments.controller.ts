import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  Headers,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
} from '@nestjs/common';
import { BookingErrorCode, PermissionCode, RoleCode } from '@scenovix/shared';

import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Permissions } from '../../common/decorators/permissions.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import type {
  AuthenticatedUserContext,
  RequestWithAuth,
} from '../../common/interfaces/request-context.interface';
import { DatabaseService } from '../../database/database.service';
import { BookingsService } from '../bookings/bookings.service';
import { RequestRefundDto } from './dto/payments.dto';
import { PaymentService } from './payment.service';

@Roles(RoleCode.SuperAdmin, RoleCode.BranchManager)
@Controller('admin/bookings')
export class AdminPaymentsController {
  constructor(
    private readonly databaseService: DatabaseService,
    private readonly bookingsService: BookingsService,
    private readonly paymentService: PaymentService,
  ) {}

  private assertBranchAuthorized(branchId: string, actor: AuthenticatedUserContext): void {
    if (actor.roles.includes(RoleCode.SuperAdmin)) {
      return;
    }
    const assigned = actor.assignedBranches.some((b) => b.branchId === branchId);
    if (!assigned) {
      throw new ForbiddenException({
        error: BookingErrorCode.BookingNotOwned,
        message: 'You do not have branch access to inspect or refund bookings in this branch.',
      });
    }
  }

  @Permissions(PermissionCode.PaymentView)
  @Get(':bookingId')
  async getBookingDetailForAdmin(
    @Param('bookingId', new ParseUUIDPipe()) bookingId: string,
    @CurrentUser() actor: AuthenticatedUserContext,
  ) {
    const detail = await this.bookingsService.loadBookingDetailWithinExecutor(
      this.databaseService.getClient(),
      bookingId,
    );
    this.assertBranchAuthorized(detail.branchId, actor);
    return {
      success: true,
      data: detail,
    };
  }

  @Permissions(PermissionCode.PaymentRefund)
  @Post(':bookingId/refunds')
  async initiateAdminRefund(
    @Param('bookingId', new ParseUUIDPipe()) bookingId: string,
    @Body() dto: RequestRefundDto,
    @Headers('idempotency-key') idempotencyKey: string | undefined,
    @CurrentUser() actor: AuthenticatedUserContext,
    @Req() req: RequestWithAuth,
  ) {
    const detail = await this.bookingsService.loadBookingDetailWithinExecutor(
      this.databaseService.getClient(),
      bookingId,
    );
    this.assertBranchAuthorized(detail.branchId, actor);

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
