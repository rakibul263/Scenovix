import { Module } from '@nestjs/common';

import { AuthModule } from '../auth/auth.module';
import { BranchAccessModule } from '../branch-access/branch-access.module';
import { SessionsModule } from '../sessions/sessions.module';
import { UsersModule } from '../users/users.module';
import { CustomerTicketsController } from './customer-tickets.controller';
import { PosTicketsController } from './pos-tickets.controller';
import { PublicTicketsController } from './public-tickets.controller';
import { TicketCredentialService } from './ticket-credential.service';
import { TicketDocumentService } from './ticket-document.service';
import { TicketIssuanceService } from './ticket-issuance.service';
import { TicketNotificationService } from './ticket-notification.service';
import { TicketStateMachineService } from './ticket-state-machine.service';
import { TicketVerificationService } from './ticket-verification.service';

@Module({
  imports: [AuthModule, SessionsModule, UsersModule, BranchAccessModule],
  controllers: [CustomerTicketsController, PosTicketsController, PublicTicketsController],
  providers: [
    TicketCredentialService,
    TicketStateMachineService,
    TicketIssuanceService,
    TicketNotificationService,
    TicketDocumentService,
    TicketVerificationService,
  ],
  exports: [
    TicketCredentialService,
    TicketStateMachineService,
    TicketIssuanceService,
    TicketNotificationService,
    TicketDocumentService,
    TicketVerificationService,
  ],
})
export class TicketsModule {}
