import { Controller, Get, Header, Param, ParseUUIDPipe, Query, Res } from '@nestjs/common';
import { PermissionCode, RoleCode, type TicketStatusValue } from '@scenovix/shared';
import type { Response } from 'express';

import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Permissions } from '../../common/decorators/permissions.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import type { AuthenticatedUserContext } from '../../common/interfaces/request-context.interface';
import { TicketDocumentService } from './ticket-document.service';
import { TicketVerificationService } from './ticket-verification.service';

@Roles(RoleCode.Customer)
@Controller('customer/tickets')
export class CustomerTicketsController {
  constructor(
    private readonly verificationService: TicketVerificationService,
    private readonly documentService: TicketDocumentService,
  ) {}

  @Permissions(PermissionCode.TicketView)
  @Get()
  async listMyTickets(
    @CurrentUser() actor: AuthenticatedUserContext,
    @Query('status') status?: TicketStatusValue,
    @Query('bookingId') bookingId?: string,
  ) {
    const data = await this.verificationService.listCustomerTickets(actor.id, {
      status,
      bookingId,
    });
    return {
      success: true,
      data,
    };
  }

  @Permissions(PermissionCode.TicketView)
  @Get('booking/:bookingId')
  async getBookingTickets(
    @Param('bookingId', ParseUUIDPipe) bookingId: string,
    @CurrentUser() actor: AuthenticatedUserContext,
  ) {
    const data = await this.verificationService.getCustomerTicketsForBooking(actor.id, bookingId);
    return {
      success: true,
      data,
    };
  }

  @Permissions(PermissionCode.TicketView)
  @Get(':ticketId')
  async getTicketDetail(
    @Param('ticketId', ParseUUIDPipe) ticketId: string,
    @CurrentUser() actor: AuthenticatedUserContext,
  ) {
    const data = await this.verificationService.getCustomerTicketById(actor.id, ticketId);
    return {
      success: true,
      data,
    };
  }

  @Permissions(PermissionCode.TicketView)
  @Header('Cache-Control', 'no-store')
  @Get(':ticketId/pdf')
  async downloadTicketPdf(
    @Param('ticketId', ParseUUIDPipe) ticketId: string,
    @CurrentUser() actor: AuthenticatedUserContext,
    @Res() res: Response,
  ) {
    const ticket = await this.verificationService.getCustomerTicketById(actor.id, ticketId);
    const pdfBuffer = await this.documentService.buildTicketPdf(ticket);

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="scenovix-ticket-${ticket.ticketNumber}.pdf"`,
    );
    res.send(pdfBuffer);
  }
}
