import { Controller, Get, Header, Param } from '@nestjs/common';

import { Public } from '../../common/decorators/public.decorator';
import { RateLimit } from '../../common/decorators/rate-limit.decorator';
import { TicketVerificationService } from './ticket-verification.service';

@Controller('public/tickets')
export class PublicTicketsController {
  constructor(private readonly verificationService: TicketVerificationService) {}

  @Public()
  @RateLimit({ limit: 40, ttlSeconds: 60 })
  @Header('Cache-Control', 'no-store')
  @Get('verify/:token')
  async inspectToken(@Param('token') token: string) {
    const data = await this.verificationService.publicInspectToken(token);
    return {
      success: true,
      data,
    };
  }
}
