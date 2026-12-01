import { pgEnum } from 'drizzle-orm/pg-core';

export const userStatusEnum = pgEnum('user_status', [
  'ACTIVE',
  'INACTIVE',
  'SUSPENDED',
  'PENDING_VERIFICATION',
]);

export const branchStatusEnum = pgEnum('branch_status', [
  'ACTIVE',
  'INACTIVE',
  'MAINTENANCE',
  'ARCHIVED',
]);

export const cinemaStatusEnum = pgEnum('cinema_status', [
  'ACTIVE',
  'INACTIVE',
  'MAINTENANCE',
  'ARCHIVED',
]);

export const screenStatusEnum = pgEnum('screen_status', ['ACTIVE', 'INACTIVE', 'MAINTENANCE']);

export const screenTypeEnum = pgEnum('screen_type', [
  'STANDARD_2D',
  'DIGITAL_3D',
  'IMAX',
  'DOLBY_ATMOS',
  'VIP_LOUNGE',
  'FOUR_DX',
  'PREMIUM',
  'CUSTOM',
]);

export const layoutElementTypeEnum = pgEnum('layout_element_type', [
  'AISLE',
  'WALKWAY',
  'ACCESSIBLE_SPACE',
  'EXIT',
  'STAIRS',
  'CUSTOM',
]);

export const layoutElementOrientationEnum = pgEnum('layout_element_orientation', [
  'HORIZONTAL',
  'VERTICAL',
  'NONE',
]);

export const layoutVersionStatusEnum = pgEnum('layout_version_status', [
  'DRAFT',
  'PUBLISHED',
  'ARCHIVED',
]);

export const sectionTypeEnum = pgEnum('section_type', [
  'LEFT',
  'CENTER',
  'RIGHT',
  'BALCONY',
  'CUSTOM',
]);

export const seatStatusEnum = pgEnum('seat_status', ['ACTIVE', 'BLOCKED', 'REMOVED']);

export const seatCategoryEnum = pgEnum('seat_category', [
  'STANDARD',
  'PREMIUM',
  'VIP',
  'COUPLE',
  'ACCESSIBLE',
]);

export const seatAllocationStatusEnum = pgEnum('seat_allocation_status', [
  'AVAILABLE',
  'HELD',
  'SOLD',
  'BOOKED',
  'BLOCKED',
  'UNAVAILABLE',
]);

export const seatHoldStatusEnum = pgEnum('seat_hold_status', [
  'ACTIVE',
  'RELEASED',
  'EXPIRED',
  'CONSUMED',
]);

export const movieStatusEnum = pgEnum('movie_status', [
  'DRAFT',
  'PUBLISHED',
  'COMING_SOON',
  'NOW_SHOWING',
  'ENDED',
  'ARCHIVED',
]);

export const movieMediaTypeEnum = pgEnum('movie_media_type', [
  'POSTER',
  'BACKDROP',
  'BANNER',
  'TRAILER',
  'GALLERY',
  'STILL',
]);

export const showtimeStatusEnum = pgEnum('showtime_status', [
  'DRAFT',
  'SCHEDULED',
  'PUBLISHED',
  'ACTIVE',
  'COMPLETED',
  'CANCELLED',
]);

export const bookingStatusEnum = pgEnum('booking_status', [
  'PENDING',
  'CONFIRMED',
  'CANCELLED',
  'EXPIRED',
  'REFUND_PENDING',
  'PARTIALLY_REFUNDED',
  'REFUNDED',
  'FAILED',
]);

export const bookingChannelEnum = pgEnum('booking_channel', ['ONLINE', 'POS']);

export const paymentStatusEnum = pgEnum('payment_status', [
  'PENDING',
  'PROCESSING',
  'PAID',
  'FAILED',
  'CANCELLED',
  'EXPIRED',
  'REFUND_PENDING',
  'PARTIALLY_REFUNDED',
  'REFUNDED',
]);

export const paymentWebhookStatusEnum = pgEnum('payment_webhook_status', [
  'RECEIVED',
  'PROCESSED',
  'DUPLICATE',
  'IGNORED',
  'FAILED',
]);

export const paymentMethodEnum = pgEnum('payment_method', [
  'CASH',
  'CARD',
  'BKASH',
  'NAGAD',
  'STRIPE',
  'SSLCOMMERZ',
  'OTHER',
]);

export const paymentTransactionTypeEnum = pgEnum('payment_transaction_type', [
  'AUTHORIZATION',
  'CAPTURE',
  'CHARGE',
  'VOID',
  'REFUND',
]);

export const refundStatusEnum = pgEnum('refund_status', [
  'PENDING',
  'PROCESSING',
  'SUCCEEDED',
  'FAILED',
  'CANCELLED',
]);

export const ticketStatusEnum = pgEnum('ticket_status', [
  'ISSUED',
  'CHECKED_IN',
  'CANCELLED',
  'REFUNDED',
  'EXPIRED',
  'VOIDED',
]);

export const ticketVerificationMethodEnum = pgEnum('ticket_verification_method', ['QR', 'MANUAL']);

export const ticketScanResultEnum = pgEnum('ticket_scan_result', [
  'VALID',
  'ALREADY_CHECKED_IN',
  'CANCELLED',
  'REFUNDED',
  'EXPIRED',
  'VOIDED',
  'INVALID',
  'WRONG_BRANCH',
  'NOT_YET_VALID',
  'SHOWTIME_CLOSED',
]);

export const employeeStatusEnum = pgEnum('employee_status', ['ACTIVE', 'INACTIVE', 'SUSPENDED']);

export const cashierShiftStatusEnum = pgEnum('cashier_shift_status', [
  'OPEN',
  'CLOSED',
  'RECONCILED',
  'DISCREPANCY',
]);

export const reconciliationStatusEnum = pgEnum('reconciliation_status', [
  'BALANCED',
  'OVER',
  'SHORT',
  'RESOLVED',
]);

export const discountTypeEnum = pgEnum('discount_type', ['FIXED', 'PERCENTAGE']);

export const notificationChannelEnum = pgEnum('notification_channel', [
  'EMAIL',
  'SMS',
  'IN_APP',
  'PUSH',
]);

export const authPortalEnum = pgEnum('auth_portal', ['CUSTOMER', 'ADMIN', 'EMPLOYEE']);

export const posCashAdjustmentTypeEnum = pgEnum('pos_cash_adjustment_type', [
  'PAID_IN',
  'PAID_OUT',
  'SAFE_DROP',
]);

export const shiftApprovalStatusEnum = pgEnum('shift_approval_status', [
  'NOT_REQUIRED',
  'PENDING_APPROVAL',
  'APPROVED',
  'REJECTED',
]);

export const realtimeOutboxStatusEnum = pgEnum('realtime_outbox_status', [
  'PENDING',
  'PROCESSING',
  'DELIVERED',
  'FAILED',
  'DEAD_LETTER',
]);

export const notificationCategoryEnum = pgEnum('notification_category', [
  'BOOKING',
  'PAYMENT',
  'TICKET',
  'SHOWTIME',
  'MOVIE',
  'BRANCH_OPERATIONS',
  'EMPLOYEE_ADMIN',
  'SYSTEM_ALERT',
]);

export const notificationDeliveryStatusEnum = pgEnum('notification_delivery_status', [
  'PENDING',
  'DELIVERED',
  'FAILED',
  'SKIPPED',
]);
