import type {
  AvailablePaymentMethodDto,
  PaymentMethodValue,
  PaymentProviderCode,
  PaymentStatusValue,
  RefundStatusValue,
} from '@scenovix/shared';

export interface ProviderInitiatePaymentInput {
  paymentId: string;
  bookingId: string;
  bookingReference: string;
  transactionReference: string;
  amount: string;
  currency: string;
  paymentMethod: PaymentMethodValue;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  movieTitle: string;
  branchName: string;
  successUrl: string;
  failUrl: string;
  cancelUrl: string;
  ipnUrl: string;
  expiresAt: Date | null;
}

export interface ProviderInitiatePaymentResult {
  provider: PaymentProviderCode;
  providerReference: string;
  gatewaySessionKey: string | null;
  redirectUrl: string;
  rawMetadata: Record<string, unknown>;
}

export interface ProviderVerifyPaymentInput {
  providerReference: string;
  gatewaySessionKey?: string | null;
  valId?: string;
  expectedAmount: string;
  expectedCurrency: string;
  simulatedOutcome?: 'SUCCESS' | 'FAILED' | 'CANCELLED' | 'PENDING';
}

export interface ProviderVerifyPaymentResult {
  status: PaymentStatusValue;
  verifiedAmount: string | null;
  verifiedCurrency: string | null;
  providerReference: string;
  valId: string | null;
  bankTransactionId: string | null;
  failureReason: string | null;
  rawMetadata: Record<string, unknown>;
}

export interface ProviderWebhookCheckResult {
  valid: boolean;
  reason?: string;
}

export interface ProviderParsedWebhookEvent {
  eventKey: string;
  eventType: string;
  providerReference: string;
  valId: string | null;
  bankTransactionId: string | null;
  statusHint: 'SUCCESS' | 'FAILED' | 'CANCELLED' | 'PENDING';
  reportedAmount: string | null;
  reportedCurrency: string | null;
  redactedPayload: Record<string, unknown>;
}

export interface ProviderRefundInput {
  refundId: string;
  providerReference: string;
  bankTransactionId: string | null;
  refundAmount: string;
  currency: string;
  reason: string;
}

export interface ProviderRefundResult {
  status: RefundStatusValue;
  providerRefundReference: string | null;
  failureReason: string | null;
  rawMetadata: Record<string, unknown>;
}

export interface PaymentGatewayAdapter {
  readonly providerCode: PaymentProviderCode;
  readonly displayName: string;
  readonly isSandbox: boolean;
  isConfigured(): boolean;
  supportsAutomaticRefund(): boolean;
  getSupportedMethods(): AvailablePaymentMethodDto[];
  initiatePayment(input: ProviderInitiatePaymentInput): Promise<ProviderInitiatePaymentResult>;
  verifyPayment(input: ProviderVerifyPaymentInput): Promise<ProviderVerifyPaymentResult>;
  verifyWebhookSignature(
    payload: Record<string, unknown>,
    headers: Record<string, string | string[] | undefined>,
    rawBody?: Buffer | string,
  ): ProviderWebhookCheckResult;
  parseWebhookEvent(payload: Record<string, unknown>): ProviderParsedWebhookEvent;
  initiateRefund(input: ProviderRefundInput): Promise<ProviderRefundResult>;
}
