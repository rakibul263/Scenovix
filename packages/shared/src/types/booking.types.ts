import type { HoldChannelValue } from './inventory.types';

export type BookingStatusValue =
  | 'PENDING'
  | 'CONFIRMED'
  | 'CANCELLED'
  | 'EXPIRED'
  | 'REFUND_PENDING'
  | 'PARTIALLY_REFUNDED'
  | 'REFUNDED'
  | 'FAILED';

export type PaymentStatusValue =
  | 'PENDING'
  | 'PROCESSING'
  | 'PAID'
  | 'FAILED'
  | 'CANCELLED'
  | 'EXPIRED'
  | 'REFUND_PENDING'
  | 'PARTIALLY_REFUNDED'
  | 'REFUNDED';

export type PaymentMethodValue =
  'CASH' | 'CARD' | 'BKASH' | 'NAGAD' | 'STRIPE' | 'SSLCOMMERZ' | 'OTHER';

export type PaymentProviderCode = 'sslcommerz' | 'sandbox_test' | 'none';

export type RefundStatusValue = 'PENDING' | 'PROCESSING' | 'SUCCEEDED' | 'FAILED' | 'CANCELLED';

export enum BookingErrorCode {
  HoldNotFound = 'HOLD_NOT_FOUND',
  HoldNotOwned = 'HOLD_NOT_OWNED',
  HoldExpired = 'HOLD_EXPIRED',
  HoldAlreadyConverted = 'HOLD_ALREADY_CONVERTED',
  ShowtimeNotBookable = 'SHOWTIME_NOT_BOOKABLE',
  BookingNotFound = 'BOOKING_NOT_FOUND',
  BookingNotOwned = 'BOOKING_NOT_OWNED',
  InvalidBookingTransition = 'INVALID_BOOKING_TRANSITION',
  PaymentNotFound = 'PAYMENT_NOT_FOUND',
  InvalidPaymentTransition = 'INVALID_PAYMENT_TRANSITION',
  PaymentProviderUnavailable = 'PAYMENT_PROVIDER_UNAVAILABLE',
  PaymentMethodUnsupported = 'PAYMENT_METHOD_UNSUPPORTED',
  PaymentAmountMismatch = 'PAYMENT_AMOUNT_MISMATCH',
  PaymentCurrencyMismatch = 'PAYMENT_CURRENCY_MISMATCH',
  PaymentVerificationFailed = 'PAYMENT_VERIFICATION_FAILED',
  WebhookInvalidSignature = 'WEBHOOK_INVALID_SIGNATURE',
  PromoInvalid = 'PROMO_INVALID',
  PromoExpired = 'PROMO_EXPIRED',
  PromoUsageExceeded = 'PROMO_USAGE_EXCEEDED',
  PromoNotEligible = 'PROMO_NOT_ELIGIBLE',
  CancellationNotPermitted = 'CANCELLATION_NOT_PERMITTED',
  RefundNotPermitted = 'REFUND_NOT_PERMITTED',
  LatePaymentConflict = 'LATE_PAYMENT_CONFLICT',
  IdempotencyConflict = 'IDEMPOTENCY_CONFLICT',
}

export interface AppliedDiscountBreakdownDto {
  discountId: string;
  code: string;
  name: string;
  discountType: 'FIXED' | 'PERCENTAGE';
  discountValue: string;
  discountAmount: string;
}

export interface BookingPriceBreakdownDto {
  seatCount: number;
  seatSubtotal: string;
  categoryAdjustmentSummary: string;
  discountAmount: string;
  appliedDiscount: AppliedDiscountBreakdownDto | null;
  serviceFeeAmount: string;
  taxRatePercent: string;
  taxAmount: string;
  totalAmount: string;
  currency: string;
  pricingRuleNotes: string[];
}

export interface BookingSeatDto {
  id: string;
  seatId: string;
  showtimeSeatId: string;
  seatLabel: string;
  rowLabel: string | null;
  sectionName: string | null;
  categoryName: string;
  unitPrice: string;
  ticketPrice: string;
  currency: string;
}

export interface BookingStatusHistoryDto {
  id: string;
  fromStatus: BookingStatusValue | null;
  toStatus: BookingStatusValue;
  actorType: string;
  changedByUserId: string | null;
  reason: string | null;
  correlationId: string | null;
  createdAt: string;
}

export interface BookingPaymentSummaryDto {
  id: string;
  provider: string;
  paymentMethod: PaymentMethodValue;
  status: PaymentStatusValue;
  amount: string;
  currency: string;
  providerReference: string | null;
  gatewayUrl: string | null;
  failureReason: string | null;
  expiresAt: string | null;
  paidAt: string | null;
  verifiedAt: string | null;
  createdAt: string;
}

export interface BookingRefundDto {
  id: string;
  paymentId: string;
  amount: string;
  currency: string;
  reason: string;
  status: RefundStatusValue;
  providerReference: string | null;
  failureReason: string | null;
  processedAt: string | null;
  createdAt: string;
}

export interface CancellationPolicySnapshotDto {
  allowCustomerCancellation: boolean;
  cancellationCutoffMinutes: number;
  automaticRefundSupported: boolean;
  policySummary: string;
}

export interface AvailablePaymentMethodDto {
  provider: PaymentProviderCode;
  method: PaymentMethodValue;
  label: string;
  description: string;
  isSandbox: boolean;
}

export interface CheckoutOptionsDto {
  configured: boolean;
  activeProvider: PaymentProviderCode;
  providerLabel: string;
  isSandboxMode: boolean;
  supportedMethods: AvailablePaymentMethodDto[];
  notice: string | null;
}

export interface BookingSummaryDto {
  id: string;
  bookingReference: string;
  receiptNumber?: string | null;
  status: BookingStatusValue;
  paymentStatus: PaymentStatusValue;
  channel: HoldChannelValue;
  movieTitle: string;
  posterUrl: string | null;
  branchId: string;
  branchName: string;
  branchTimezone: string;
  cinemaName: string;
  screenName: string;
  showtimeId: string;
  showtimeStart: string;
  showtimeEnd: string;
  seatCount: number;
  seatLabels: string[];
  totalAmount: string;
  currency: string;
  requiresManualReview: boolean;
  expiresAt: string | null;
  confirmedAt: string | null;
  cancelledAt: string | null;
  createdAt: string;
}

export interface BookingDetailDto extends BookingSummaryDto {
  holdGroupId: string | null;
  layoutVersionId: string | null;
  customerNameSnapshot: string | null;
  customerEmailSnapshot: string | null;
  customerPhoneSnapshot: string | null;
  subtotal: string;
  discountAmount: string;
  serviceFeeAmount: string;
  taxAmount: string;
  priceBreakdown: BookingPriceBreakdownDto;
  cancellationPolicy: CancellationPolicySnapshotDto;
  reconciliationNote: string | null;
  seats: BookingSeatDto[];
  payments: BookingPaymentSummaryDto[];
  refunds: BookingRefundDto[];
  statusHistory: BookingStatusHistoryDto[];
  serverNow: string;
  checkoutOptions: CheckoutOptionsDto;
}

export interface PaymentInitiationResultDto {
  bookingId: string;
  bookingReference: string;
  paymentId: string;
  provider: string;
  paymentMethod: PaymentMethodValue;
  status: PaymentStatusValue;
  amount: string;
  currency: string;
  providerReference: string;
  redirectUrl: string;
  isSandbox: boolean;
  expiresAt: string | null;
}

export interface PaymentVerificationResultDto {
  verified: boolean;
  bookingId: string;
  bookingReference: string;
  bookingStatus: BookingStatusValue;
  paymentId: string;
  paymentStatus: PaymentStatusValue;
  amount: string;
  currency: string;
  provider: string;
  providerReference: string | null;
  requiresManualReview: boolean;
  message: string;
}
