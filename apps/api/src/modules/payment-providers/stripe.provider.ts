import { createHmac, timingSafeEqual } from 'node:crypto';

import {
  BadGatewayException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  type AvailablePaymentMethodDto,
  BookingErrorCode,
  formatMinorUnitsToDecimal,
  parseDecimalToMinorUnits,
  type PaymentProviderCode,
} from '@scenovix/shared';

import type { PaymentConfiguration } from '../../config/payment.config';
import type {
  PaymentGatewayAdapter,
  ProviderInitiatePaymentInput,
  ProviderInitiatePaymentResult,
  ProviderParsedWebhookEvent,
  ProviderRefundInput,
  ProviderRefundResult,
  ProviderVerifyPaymentInput,
  ProviderVerifyPaymentResult,
  ProviderWebhookCheckResult,
} from './payment-provider.interface';

const STRIPE_API_BASE_URL = 'https://api.stripe.com/v1';
const STRIPE_WEBHOOK_TOLERANCE_SECONDS = 300;
const ZERO_DECIMAL_CURRENCIES = new Set([
  'bif',
  'clp',
  'djf',
  'gnf',
  'jpy',
  'kmf',
  'krw',
  'mga',
  'pyg',
  'rwf',
  'ugx',
  'vnd',
  'vuv',
  'xaf',
  'xof',
  'xpf',
]);

function toStripeUnitAmount(amountDecimal: string, currency: string): string {
  const minorTwoDecimals = parseDecimalToMinorUnits(amountDecimal);
  if (ZERO_DECIMAL_CURRENCIES.has(currency.trim().toLowerCase())) {
    return (minorTwoDecimals / 100n).toString();
  }
  return minorTwoDecimals.toString();
}

function fromStripeUnitAmount(unitAmount: unknown, currency: string | null): string | null {
  if (typeof unitAmount !== 'number' || !Number.isFinite(unitAmount)) {
    return null;
  }
  const rounded = BigInt(Math.round(unitAmount));
  if (currency && ZERO_DECIMAL_CURRENCIES.has(currency.trim().toLowerCase())) {
    return formatMinorUnitsToDecimal(rounded * 100n);
  }
  return formatMinorUnitsToDecimal(rounded);
}

function timingSafeHexEquals(a: string, b: string): boolean {
  const normA = a.trim().toLowerCase();
  const normB = b.trim().toLowerCase();
  if (!normA || normA.length !== normB.length) {
    return false;
  }
  return timingSafeEqual(Buffer.from(normA, 'utf8'), Buffer.from(normB, 'utf8'));
}

function redactStripePayload(payload: Record<string, unknown>): Record<string, unknown> {
  const blocked = new Set([
    'client_secret',
    'authorization',
    'api_key',
    'secret',
    'webhook_secret',
    'card_number',
    'cvc',
  ]);
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(payload)) {
    out[k] = blocked.has(k.toLowerCase()) ? '[REDACTED]' : v;
  }
  return out;
}

function extractStripeId(value: unknown): string | null {
  if (typeof value === 'string' && value.trim()) {
    return value.trim();
  }
  if (value && typeof value === 'object' && 'id' in value) {
    const nestedId = (value as { id?: unknown }).id;
    if (typeof nestedId === 'string' && nestedId.trim()) {
      return nestedId.trim();
    }
  }
  return null;
}

function extractStripeMetadata(
  obj: Record<string, unknown> | null,
): Record<string, unknown> | null {
  if (!obj || !obj.metadata || typeof obj.metadata !== 'object') {
    return null;
  }
  return obj.metadata as Record<string, unknown>;
}

function appendQueryParam(rawUrl: string, key: string, value: string): string {
  const sep = rawUrl.includes('?') ? '&' : '?';
  return `${rawUrl}${sep}${encodeURIComponent(key)}=${value}`;
}

function extractHeaderValue(
  headers: Record<string, string | string[] | undefined>,
  targetName: string,
): string {
  const lowerTarget = targetName.toLowerCase();
  for (const [key, val] of Object.entries(headers)) {
    if (key.toLowerCase() !== lowerTarget || !val) {
      continue;
    }
    return Array.isArray(val) ? (val[0] ?? '').trim() : val.trim();
  }
  return '';
}

/**
 * Official Stripe Checkout & Refunds API Adapter.
 * Implements Stripe REST API v1 (`https://docs.stripe.com/api`):
 * - Checkout Session creation (`POST /v1/checkout/sessions`)
 * - Server-side Checkout Session retrieval (`GET /v1/checkout/sessions/:id`)
 * - Webhook `Stripe-Signature` HMAC-SHA256 verification over raw request payload
 * - Automatic Refund creation (`POST /v1/refunds`)
 */
@Injectable()
export class StripePaymentProvider implements PaymentGatewayAdapter {
  private readonly logger = new Logger(StripePaymentProvider.name);
  readonly providerCode: PaymentProviderCode = 'stripe';
  readonly displayName = 'Stripe Checkout (Cards, Apple Pay & Google Pay)';

  constructor(private readonly configService: ConfigService) {}

  private getConfig(): PaymentConfiguration['stripe'] {
    return this.configService.getOrThrow<PaymentConfiguration>('payment').stripe;
  }

  get isSandbox(): boolean {
    return this.getConfig().sandbox;
  }

  isConfigured(): boolean {
    return this.getConfig().configured;
  }

  supportsAutomaticRefund(): boolean {
    return this.isConfigured();
  }

  getSupportedMethods(): AvailablePaymentMethodDto[] {
    if (!this.isConfigured()) {
      return [];
    }

    return [
      {
        provider: 'stripe',
        method: 'STRIPE',
        label: 'Stripe Checkout (Cards & Express Wallets)',
        description:
          'Pay securely via Stripe hosted Checkout with Visa, Mastercard, Amex, or Apple/Google Pay.',
        isSandbox: this.isSandbox,
      },
      {
        provider: 'stripe',
        method: 'CARD',
        label: 'Debit / Credit Card via Stripe',
        description: 'Process Visa, Mastercard, or international bank cards securely via Stripe.',
        isSandbox: this.isSandbox,
      },
    ];
  }

  async initiatePayment(
    input: ProviderInitiatePaymentInput,
  ): Promise<ProviderInitiatePaymentResult> {
    const cfg = this.getConfig();
    if (!cfg.configured) {
      throw new ServiceUnavailableException({
        error: BookingErrorCode.PaymentProviderUnavailable,
        message: 'Stripe credentials are not configured on the server.',
      });
    }

    const currencyLower = input.currency.trim().toLowerCase();
    const unitAmount = toStripeUnitAmount(input.amount, currencyLower);
    const successUrlWithSession = appendQueryParam(
      input.successUrl,
      'session_id',
      '{CHECKOUT_SESSION_ID}',
    );

    const params = new URLSearchParams({
      mode: 'payment',
      success_url: successUrlWithSession,
      cancel_url: input.cancelUrl,
      client_reference_id: input.transactionReference,
      'line_items[0][price_data][currency]': currencyLower,
      'line_items[0][price_data][product_data][name]': `Cinema Tickets: ${input.movieTitle}`.slice(
        0,
        200,
      ),
      'line_items[0][price_data][product_data][description]':
        `Booking ${input.bookingReference} - ${input.branchName}`.slice(0, 200),
      'line_items[0][price_data][unit_amount]': unitAmount,
      'line_items[0][quantity]': '1',
      'metadata[bookingId]': input.bookingId,
      'metadata[paymentId]': input.paymentId,
      'metadata[transactionReference]': input.transactionReference,
      'payment_intent_data[metadata][bookingId]': input.bookingId,
      'payment_intent_data[metadata][paymentId]': input.paymentId,
      'payment_intent_data[metadata][transactionReference]': input.transactionReference,
    });

    if (input.customerEmail.includes('@')) {
      params.set('customer_email', input.customerEmail.slice(0, 254));
    }

    // Stripe requires Checkout Session `expires_at` >= 30 minutes (1800s) and <= 24h from creation.
    if (input.expiresAt) {
      const nowSec = Math.floor(Date.now() / 1000);
      const targetSec = Math.floor(input.expiresAt.getTime() / 1000);
      if (targetSec >= nowSec + 1860 && targetSec <= nowSec + 86_000) {
        params.set('expires_at', String(targetSec));
      }
    }

    let responseJson: Record<string, unknown>;
    try {
      const response = await fetch(`${STRIPE_API_BASE_URL}/checkout/sessions`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${cfg.secretKey}`,
          'Content-Type': 'application/x-www-form-urlencoded',
          'Idempotency-Key': `checkout_${input.paymentId}_${input.transactionReference}`,
        },
        body: params.toString(),
        signal: AbortSignal.timeout(15_000),
      });

      responseJson = (await response.json()) as Record<string, unknown>;
      if (!response.ok) {
        const stripeErr = responseJson.error as { message?: string } | undefined;
        throw new Error(stripeErr?.message || `HTTP ${response.status}`);
      }
    } catch (error) {
      this.logger.warn(
        `Stripe Checkout session initiation failed for ref ${input.transactionReference}: ${
          error instanceof Error ? error.message : 'unknown'
        }`,
      );
      throw new BadGatewayException({
        error: BookingErrorCode.PaymentProviderUnavailable,
        message: 'Unable to initialize Stripe Checkout session right now. Please try again.',
      });
    }

    const sessionId = typeof responseJson.id === 'string' ? responseJson.id : '';
    const sessionUrl = typeof responseJson.url === 'string' ? responseJson.url : '';
    if (!sessionId || !sessionUrl) {
      throw new BadGatewayException({
        error: BookingErrorCode.PaymentProviderUnavailable,
        message: 'Stripe declined to initialize a Checkout Session URL.',
      });
    }

    return {
      provider: 'stripe',
      providerReference: input.transactionReference,
      gatewaySessionKey: sessionId,
      redirectUrl: sessionUrl,
      rawMetadata: redactStripePayload({
        sessionId,
        status: responseJson.status,
        payment_status: responseJson.payment_status,
        livemode: responseJson.livemode,
      }),
    };
  }

  async verifyPayment(input: ProviderVerifyPaymentInput): Promise<ProviderVerifyPaymentResult> {
    const cfg = this.getConfig();
    if (!cfg.configured) {
      throw new ServiceUnavailableException({
        error: BookingErrorCode.PaymentProviderUnavailable,
        message: 'Stripe credentials are not configured.',
      });
    }

    const sessionId =
      (input.valId?.startsWith('cs_') ? input.valId : '') ||
      (input.gatewaySessionKey?.startsWith('cs_') ? input.gatewaySessionKey : '') ||
      (input.providerReference.startsWith('cs_') ? input.providerReference : '');

    if (!sessionId) {
      return {
        status: 'PENDING',
        verifiedAmount: null,
        verifiedCurrency: null,
        providerReference: input.providerReference,
        valId: null,
        bankTransactionId: null,
        failureReason: 'Missing Stripe Checkout Session ID for server-side verification.',
        rawMetadata: {},
      };
    }

    let data: Record<string, unknown>;
    try {
      const response = await fetch(
        `${STRIPE_API_BASE_URL}/checkout/sessions/${encodeURIComponent(sessionId)}?expand[]=payment_intent`,
        {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${cfg.secretKey}`,
          },
          signal: AbortSignal.timeout(15_000),
        },
      );

      data = (await response.json()) as Record<string, unknown>;
      if (!response.ok) {
        const stripeErr = data.error as { message?: string } | undefined;
        throw new Error(stripeErr?.message || `HTTP ${response.status}`);
      }
    } catch (error) {
      throw new BadGatewayException({
        error: BookingErrorCode.PaymentVerificationFailed,
        message: `Stripe verification request failed: ${
          error instanceof Error ? error.message : 'network error'
        }`,
      });
    }

    const metadata = extractStripeMetadata(data);
    const providerReference =
      (typeof data.client_reference_id === 'string' && data.client_reference_id) ||
      (typeof metadata?.transactionReference === 'string' && metadata.transactionReference) ||
      input.providerReference;

    const paymentIntentObj =
      data.payment_intent && typeof data.payment_intent === 'object'
        ? (data.payment_intent as Record<string, unknown>)
        : null;
    const paymentIntentId = extractStripeId(data.payment_intent);
    const paymentStatus = String(data.payment_status ?? '').toLowerCase();
    const sessionStatus = String(data.status ?? '').toLowerCase();
    const reportedCurrency =
      typeof data.currency === 'string' ? data.currency.trim().toUpperCase() : null;
    const reportedAmount = fromStripeUnitAmount(data.amount_total, reportedCurrency);

    if (paymentStatus === 'paid' || paymentStatus === 'no_payment_required') {
      return {
        status: 'PAID',
        verifiedAmount: reportedAmount,
        verifiedCurrency: reportedCurrency,
        providerReference,
        valId: typeof data.id === 'string' ? data.id : sessionId,
        bankTransactionId: paymentIntentId,
        failureReason: null,
        rawMetadata: redactStripePayload(data),
      };
    }

    if (sessionStatus === 'expired' || paymentIntentObj?.status === 'canceled') {
      return {
        status: 'CANCELLED',
        verifiedAmount: reportedAmount,
        verifiedCurrency: reportedCurrency,
        providerReference,
        valId: typeof data.id === 'string' ? data.id : sessionId,
        bankTransactionId: paymentIntentId,
        failureReason: 'Stripe Checkout session expired or was cancelled.',
        rawMetadata: redactStripePayload(data),
      };
    }

    const lastPaymentError =
      paymentIntentObj?.last_payment_error &&
      typeof paymentIntentObj.last_payment_error === 'object'
        ? (paymentIntentObj.last_payment_error as { message?: string })
        : null;

    if (sessionStatus === 'complete' && paymentStatus === 'unpaid') {
      return {
        status: 'FAILED',
        verifiedAmount: reportedAmount,
        verifiedCurrency: reportedCurrency,
        providerReference,
        valId: typeof data.id === 'string' ? data.id : sessionId,
        bankTransactionId: paymentIntentId,
        failureReason: lastPaymentError?.message || 'Stripe Checkout completed without payment.',
        rawMetadata: redactStripePayload(data),
      };
    }

    return {
      status: 'PROCESSING',
      verifiedAmount: reportedAmount,
      verifiedCurrency: reportedCurrency,
      providerReference,
      valId: typeof data.id === 'string' ? data.id : sessionId,
      bankTransactionId: paymentIntentId,
      failureReason: lastPaymentError?.message ?? null,
      rawMetadata: redactStripePayload(data),
    };
  }

  /**
   * Implements official Stripe Webhook `Stripe-Signature` verification:
   * Header format: `t=<unix_timestamp>,v1=<hmac_sha256_hex>[,v1=...]`
   * Signed payload: `${t}.${rawBodyUtf8}` using `STRIPE_WEBHOOK_SECRET`.
   */
  verifyWebhookSignature(
    _payload: Record<string, unknown>,
    headers: Record<string, string | string[] | undefined>,
    rawBody?: Buffer | string,
  ): ProviderWebhookCheckResult {
    const cfg = this.getConfig();
    if (!cfg.webhookSecret) {
      return { valid: false, reason: 'STRIPE_WEBHOOK_SECRET is not configured.' };
    }

    if (rawBody === undefined || rawBody === null) {
      return {
        valid: false,
        reason: 'Missing raw request body for Stripe-Signature verification.',
      };
    }

    const rawText = Buffer.isBuffer(rawBody) ? rawBody.toString('utf8') : rawBody;
    if (!rawText) {
      return { valid: false, reason: 'Empty raw request body for Stripe-Signature verification.' };
    }

    const signatureHeader = extractHeaderValue(headers, 'stripe-signature');
    if (!signatureHeader) {
      return { valid: false, reason: 'Missing Stripe-Signature header.' };
    }

    let timestampPart = '';
    const v1Signatures: string[] = [];

    for (const item of signatureHeader.split(',')) {
      const idx = item.indexOf('=');
      if (idx <= 0) {
        continue;
      }
      const key = item.slice(0, idx).trim();
      const value = item.slice(idx + 1).trim();
      if (key === 't' && !timestampPart) {
        timestampPart = value;
      } else if (key === 'v1' && value) {
        v1Signatures.push(value);
      }
    }

    if (!timestampPart || v1Signatures.length === 0) {
      return { valid: false, reason: 'Malformed Stripe-Signature header.' };
    }

    const timestampSec = Number(timestampPart);
    if (!Number.isFinite(timestampSec) || timestampSec <= 0) {
      return { valid: false, reason: 'Invalid Stripe-Signature timestamp.' };
    }

    const nowSec = Math.floor(Date.now() / 1000);
    if (Math.abs(nowSec - timestampSec) > STRIPE_WEBHOOK_TOLERANCE_SECONDS) {
      return { valid: false, reason: 'Stripe-Signature timestamp outside tolerance window.' };
    }

    const expectedSig = createHmac('sha256', cfg.webhookSecret)
      .update(`${timestampPart}.${rawText}`, 'utf8')
      .digest('hex');

    const matched = v1Signatures.some((sig) => timingSafeHexEquals(expectedSig, sig));
    if (!matched) {
      return { valid: false, reason: 'Stripe-Signature verification mismatch.' };
    }

    return { valid: true };
  }

  /**
   * Deterministic helper used by unit/E2E tests to construct authentic Stripe-Signature headers.
   */
  signWebhookPayload(rawBody: string, timestampSec = Math.floor(Date.now() / 1000)): string {
    const cfg = this.getConfig();
    if (!cfg.webhookSecret) {
      throw new ServiceUnavailableException({
        error: BookingErrorCode.PaymentProviderUnavailable,
        message: 'STRIPE_WEBHOOK_SECRET is not configured for webhook signing.',
      });
    }
    const sig = createHmac('sha256', cfg.webhookSecret)
      .update(`${timestampSec}.${rawBody}`, 'utf8')
      .digest('hex');
    return `t=${timestampSec},v1=${sig}`;
  }

  parseWebhookEvent(payload: Record<string, unknown>): ProviderParsedWebhookEvent {
    const eventType = typeof payload.type === 'string' ? payload.type : 'unknown';
    const dataWrapper =
      payload.data && typeof payload.data === 'object'
        ? (payload.data as Record<string, unknown>)
        : null;
    const obj =
      dataWrapper?.object && typeof dataWrapper.object === 'object'
        ? (dataWrapper.object as Record<string, unknown>)
        : {};

    const metadata = extractStripeMetadata(obj);
    const objectType = typeof obj.object === 'string' ? obj.object : '';
    const objectId = typeof obj.id === 'string' ? obj.id : '';

    const providerReference =
      (typeof obj.client_reference_id === 'string' && obj.client_reference_id) ||
      (typeof metadata?.transactionReference === 'string' && metadata.transactionReference) ||
      objectId;

    const valId = objectType === 'checkout.session' && objectId ? objectId : null;
    const bankTransactionId =
      objectType === 'payment_intent' ? objectId || null : extractStripeId(obj.payment_intent);

    const reportedCurrency =
      typeof obj.currency === 'string' ? obj.currency.trim().toUpperCase() : null;
    const rawUnitAmount =
      obj.amount_total !== undefined
        ? obj.amount_total
        : obj.amount_received !== undefined
          ? obj.amount_received
          : obj.amount;
    const reportedAmount = fromStripeUnitAmount(rawUnitAmount, reportedCurrency);

    const paymentStatus = String(obj.payment_status ?? '').toLowerCase();
    let statusHint: ProviderParsedWebhookEvent['statusHint'] = 'PENDING';

    if (
      (eventType === 'checkout.session.completed' &&
        (paymentStatus === 'paid' || paymentStatus === 'no_payment_required')) ||
      eventType === 'checkout.session.async_payment_succeeded' ||
      eventType === 'payment_intent.succeeded'
    ) {
      statusHint = 'SUCCESS';
    } else if (
      eventType === 'checkout.session.async_payment_failed' ||
      eventType === 'payment_intent.payment_failed'
    ) {
      statusHint = 'FAILED';
    } else if (
      eventType === 'checkout.session.expired' ||
      eventType === 'payment_intent.canceled'
    ) {
      statusHint = 'CANCELLED';
    }

    const eventKey =
      typeof payload.id === 'string' && payload.id.trim()
        ? payload.id.trim()
        : `stripe:${eventType}:${providerReference}:${valId ?? objectId}`;

    return {
      eventKey,
      eventType,
      providerReference,
      valId,
      bankTransactionId,
      statusHint,
      reportedAmount,
      reportedCurrency,
      redactedPayload: redactStripePayload(payload),
    };
  }

  async initiateRefund(input: ProviderRefundInput): Promise<ProviderRefundResult> {
    const cfg = this.getConfig();
    if (!cfg.configured) {
      return {
        status: 'FAILED',
        providerRefundReference: null,
        failureReason: 'Stripe credentials are not configured.',
        rawMetadata: {},
      };
    }

    if (!input.bankTransactionId || !input.bankTransactionId.startsWith('pi_')) {
      return {
        status: 'FAILED',
        providerRefundReference: null,
        failureReason: 'Missing Stripe payment_intent ID required for API refund.',
        rawMetadata: {},
      };
    }

    const params = new URLSearchParams({
      payment_intent: input.bankTransactionId,
      amount: toStripeUnitAmount(input.refundAmount, input.currency),
      reason: 'requested_by_customer',
      'metadata[refundId]': input.refundId,
      'metadata[note]': input.reason.slice(0, 200),
    });

    try {
      const response = await fetch(`${STRIPE_API_BASE_URL}/refunds`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${cfg.secretKey}`,
          'Content-Type': 'application/x-www-form-urlencoded',
          'Idempotency-Key': `refund_${input.refundId}`,
        },
        body: params.toString(),
        signal: AbortSignal.timeout(15_000),
      });

      const data = (await response.json()) as Record<string, unknown>;
      if (!response.ok) {
        const stripeErr = data.error as { message?: string } | undefined;
        return {
          status: 'FAILED',
          providerRefundReference: null,
          failureReason:
            stripeErr?.message || `Stripe declined refund with HTTP ${response.status}.`,
          rawMetadata: redactStripePayload(data),
        };
      }

      const refundStatus = String(data.status ?? '').toLowerCase();
      const refundId = typeof data.id === 'string' ? data.id : input.refundId;

      if (refundStatus === 'succeeded') {
        return {
          status: 'SUCCEEDED',
          providerRefundReference: refundId,
          failureReason: null,
          rawMetadata: redactStripePayload(data),
        };
      }

      if (refundStatus === 'pending' || refundStatus === 'requires_action') {
        return {
          status: 'PROCESSING',
          providerRefundReference: refundId,
          failureReason: null,
          rawMetadata: redactStripePayload(data),
        };
      }

      return {
        status: 'FAILED',
        providerRefundReference: refundId,
        failureReason:
          typeof data.failure_reason === 'string'
            ? data.failure_reason
            : `Stripe refund returned status ${refundStatus}.`,
        rawMetadata: redactStripePayload(data),
      };
    } catch (error) {
      return {
        status: 'FAILED',
        providerRefundReference: null,
        failureReason:
          error instanceof Error ? error.message : 'Failed to communicate with Stripe Refunds API.',
        rawMetadata: {},
      };
    }
  }
}
