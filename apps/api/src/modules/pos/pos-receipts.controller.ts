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

import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Permissions } from '../../common/decorators/permissions.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import type {
  AuthenticatedUserContext,
  RequestWithAuth,
} from '../../common/interfaces/request-context.interface';
import { RecordReceiptPrintDto } from './dto/pos.dto';
import { PosReceiptsService } from './pos-receipts.service';

@Roles(
  RoleCode.SuperAdmin,
  RoleCode.BranchManager,
  RoleCode.BranchSupervisor,
  RoleCode.Cashier,
  RoleCode.TicketOperator,
)
@Controller('pos/receipts')
export class PosReceiptsController {
  constructor(private readonly receiptsService: PosReceiptsService) {}

  @Permissions(PermissionCode.PosSalesView)
  @Get(':bookingId')
  async getReceipt(
    @Param('bookingId', new ParseUUIDPipe()) bookingId: string,
    @CurrentUser() actor: AuthenticatedUserContext,
  ) {
    const data = await this.receiptsService.getReceiptByBookingId(actor, bookingId);
    return {
      success: true,
      data,
    };
  }

  @Permissions(PermissionCode.PosReceiptsPrint)
  @Post(':bookingId/print')
  @HttpCode(HttpStatus.OK)
  async recordPrint(
    @Param('bookingId', new ParseUUIDPipe()) bookingId: string,
    @Body() dto: RecordReceiptPrintDto,
    @CurrentUser() actor: AuthenticatedUserContext,
    @Req() req: RequestWithAuth,
  ) {
    const data = await this.receiptsService.recordReceiptPrint(actor, bookingId, dto, {
      ipAddress: req.ip,
    });
    return {
      success: true,
      data,
    };
  }
}
