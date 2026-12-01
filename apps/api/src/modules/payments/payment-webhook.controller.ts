import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { BookingErrorCode } from '@scenovix/shared';
import type { Response } from 'express';

import { Public } from '../../common/decorators/public.decorator';
import { RateLimit } from '../../common/decorators/rate-limit.decorator';
import type { RequestWithAuth } from '../../common/interfaces/request-context.interface';
import type { PaymentConfiguration } from '../../config/payment.config';
import { SandboxTestPaymentProvider } from '../payment-providers/sandbox-test.provider';
import { SandboxGatewayCompleteDto } from './dto/payments.dto';
import { PaymentService } from './payment.service';

@Public()
@Controller('payments')
export class PaymentWebhookController {
  constructor(
    private readonly paymentService: PaymentService,
    private readonly configService: ConfigService,
    private readonly sandboxProvider: SandboxTestPaymentProvider,
  ) {}

  @RateLimit({ limit: 120, ttlSeconds: 60 })
  @HttpCode(HttpStatus.OK)
  @Post('webhooks/:provider')
  async receiveWebhook(
    @Param('provider') provider: string,
    @Body() body: Record<string, unknown>,
    @Headers() headers: Record<string, string | string[] | undefined>,
    @Req() req: RequestWithAuth,
  ) {
    const result = await this.paymentService.processWebhook(provider, body ?? {}, headers, {
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });
    return {
      success: true,
      data: result,
    };
  }

  private redirectBrowserReturn(
    res: Response,
    provider: string,
    params: Record<string, unknown>,
    defaultOutcome: string,
  ): void {
    const cfg = this.configService.getOrThrow<PaymentConfiguration>('payment');
    const query = new URLSearchParams();
    query.set('provider', provider);

    const bookingId =
      typeof params.bookingId === 'string'
        ? params.bookingId
        : typeof params.value_a === 'string'
          ? params.value_a
          : '';
    const paymentId =
      typeof params.paymentId === 'string'
        ? params.paymentId
        : typeof params.value_b === 'string'
          ? params.value_b
          : '';
    const providerReference =
      typeof params.providerReference === 'string'
        ? params.providerReference
        : typeof params.tran_id === 'string'
          ? params.tran_id
          : '';
    const valId =
      typeof params.valId === 'string'
        ? params.valId
        : typeof params.val_id === 'string'
          ? params.val_id
          : '';
    const outcome = typeof params.outcome === 'string' ? params.outcome : defaultOutcome;

    if (bookingId) query.set('bookingId', bookingId);
    if (paymentId) query.set('paymentId', paymentId);
    if (providerReference) query.set('providerReference', providerReference);
    if (valId) query.set('valId', valId);
    query.set('outcome', outcome);

    res.redirect(HttpStatus.FOUND, `${cfg.frontendAppUrl}/payment/return?${query.toString()}`);
  }

  @Post('return/:provider')
  handleReturnPost(
    @Param('provider') provider: string,
    @Query() query: Record<string, unknown>,
    @Body() body: Record<string, unknown>,
    @Res() res: Response,
  ) {
    this.redirectBrowserReturn(res, provider, { ...query, ...body }, 'returned');
  }

  @Get('return/:provider')
  handleReturnGet(
    @Param('provider') provider: string,
    @Query() query: Record<string, unknown>,
    @Res() res: Response,
  ) {
    this.redirectBrowserReturn(res, provider, query, 'returned');
  }

  @Post('cancel/:provider')
  handleCancelPost(
    @Param('provider') provider: string,
    @Query() query: Record<string, unknown>,
    @Body() body: Record<string, unknown>,
    @Res() res: Response,
  ) {
    this.redirectBrowserReturn(res, provider, { ...query, ...body }, 'cancelled');
  }

  @Get('cancel/:provider')
  handleCancelGet(
    @Param('provider') provider: string,
    @Query() query: Record<string, unknown>,
    @Res() res: Response,
  ) {
    this.redirectBrowserReturn(res, provider, query, 'cancelled');
  }

  /**
   * Non-production test helper used by Sandbox Gateway UI to simulate gateway outcome
   * and trigger a signed webhook event into our backend processor.
   */
  @HttpCode(HttpStatus.OK)
  @Post('sandbox/:providerReference/complete')
  async completeSandboxSession(
    @Param('providerReference') providerReference: string,
    @Body() dto: SandboxGatewayCompleteDto,
    @Req() req: RequestWithAuth,
  ) {
    if (!this.sandboxProvider.isConfigured()) {
      throw new ForbiddenException({
        error: BookingErrorCode.PaymentProviderUnavailable,
        message: 'Sandbox payment simulator is disabled outside non-production test mode.',
      });
    }

    const payload: Record<string, unknown> = {
      eventId: `sbx-evt-${providerReference}-${dto.outcome}-${Date.now()}`,
      providerReference,
      status: dto.outcome,
      valId: `sbx-val-${providerReference}`,
    };
    const sig = this.sandboxProvider.signWebhookPayload(payload);

    const webhookOutcome = await this.paymentService.processWebhook(
      'sandbox_test',
      payload,
      { 'x-scenovix-signature': sig },
      { ipAddress: req.ip, userAgent: req.get('user-agent') },
    );

    return {
      success: true,
      data: webhookOutcome,
    };
  }
}
