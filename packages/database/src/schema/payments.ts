import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  index,
  jsonb,
  numeric,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

import { bookings } from './bookings';
import {
  paymentMethodEnum,
  paymentStatusEnum,
  paymentTransactionTypeEnum,
  paymentWebhookStatusEnum,
  refundStatusEnum,
} from './enums';
import { cashierShifts, posTerminals } from './operations';
import { users } from './users';

export const payments = pgTable(
  'payments',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    bookingId: uuid('booking_id')
      .notNull()
      .references(() => bookings.id, { onDelete: 'restrict' }),
    cashierShiftId: uuid('cashier_shift_id').references(() => cashierShifts.id, {
      onDelete: 'restrict',
    }),
    terminalId: uuid('terminal_id').references(() => posTerminals.id, { onDelete: 'restrict' }),
    collectedByEmployeeId: uuid('collected_by_employee_id').references(() => users.id, {
      onDelete: 'restrict',
    }),
    provider: varchar('provider', { length: 64 }).notNull(),
    paymentMethod: paymentMethodEnum('payment_method').notNull(),
    status: paymentStatusEnum('status').default('PENDING').notNull(),
    amount: numeric('amount', { precision: 12, scale: 2 }).notNull(),
    amountTendered: numeric('amount_tendered', { precision: 12, scale: 2 }),
    changeGiven: numeric('change_given', { precision: 12, scale: 2 }),
    currency: varchar('currency', { length: 3 }).default('USD').notNull(),
    providerReference: varchar('provider_reference', { length: 255 }),
    gatewaySessionKey: varchar('gateway_session_key', { length: 255 }),
    gatewayUrl: text('gateway_url'),
    bankTransactionId: varchar('bank_transaction_id', { length: 255 }),
    validationId: varchar('validation_id', { length: 255 }),
    idempotencyKey: varchar('idempotency_key', { length: 128 }).notNull(),
    failureReason: text('failure_reason'),
    expiresAt: timestamp('expires_at', { withTimezone: true }),
    verifiedAt: timestamp('verified_at', { withTimezone: true }),
    verificationMetadata: jsonb('verification_metadata').$type<Record<string, unknown>>(),
    paidAt: timestamp('paid_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    uniqueIndex('payments_idempotency_key_unique_idx').on(table.idempotencyKey),
    index('payments_booking_status_idx').on(table.bookingId, table.status),
    index('payments_status_created_idx').on(table.status, table.createdAt),
    index('payments_provider_reference_idx').on(table.providerReference),
    check('payments_amount_positive_chk', sql`${table.amount} > 0`),
  ],
);

export const paymentTransactions = pgTable(
  'payment_transactions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    paymentId: uuid('payment_id')
      .notNull()
      .references(() => payments.id, { onDelete: 'restrict' }),
    transactionReference: varchar('transaction_reference', { length: 128 }).notNull(),
    transactionType: paymentTransactionTypeEnum('transaction_type').notNull(),
    status: paymentStatusEnum('status').notNull(),
    amount: numeric('amount', { precision: 12, scale: 2 }).notNull(),
    currency: varchar('currency', { length: 3 }).default('USD').notNull(),
    providerResponseReference: varchar('provider_response_reference', { length: 255 }),
    metadata: jsonb('metadata').$type<Record<string, unknown>>(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('payment_transactions_reference_unique_idx').on(table.transactionReference),
    index('payment_transactions_payment_idx').on(table.paymentId, table.createdAt),
    check('payment_transactions_amount_positive_chk', sql`${table.amount} > 0`),
  ],
);

export const refunds = pgTable(
  'refunds',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    paymentId: uuid('payment_id')
      .notNull()
      .references(() => payments.id, { onDelete: 'restrict' }),
    bookingId: uuid('booking_id')
      .notNull()
      .references(() => bookings.id, { onDelete: 'restrict' }),
    processedByUserId: uuid('processed_by_user_id').references(() => users.id, {
      onDelete: 'restrict',
    }),
    idempotencyKey: varchar('idempotency_key', { length: 128 }),
    amount: numeric('amount', { precision: 12, scale: 2 }).notNull(),
    currency: varchar('currency', { length: 3 }).default('USD').notNull(),
    reason: text('reason').notNull(),
    status: refundStatusEnum('status').default('PENDING').notNull(),
    providerReference: varchar('provider_reference', { length: 255 }),
    failureReason: text('failure_reason'),
    metadata: jsonb('metadata').$type<Record<string, unknown>>(),
    processedAt: timestamp('processed_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    uniqueIndex('refunds_idempotency_key_unique_idx')
      .on(table.idempotencyKey)
      .where(sql`${table.idempotencyKey} IS NOT NULL`),
    index('refunds_payment_status_idx').on(table.paymentId, table.status),
    index('refunds_booking_status_idx').on(table.bookingId, table.status),
    index('refunds_status_created_idx').on(table.status, table.createdAt),
    index('refunds_provider_reference_idx').on(table.providerReference),
    check('refunds_amount_positive_chk', sql`${table.amount} > 0`),
  ],
);

export const paymentWebhookEvents = pgTable(
  'payment_webhook_events',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    provider: varchar('provider', { length: 64 }).notNull(),
    eventKey: varchar('event_key', { length: 255 }).notNull(),
    providerReference: varchar('provider_reference', { length: 255 }),
    bookingId: uuid('booking_id').references(() => bookings.id, { onDelete: 'set null' }),
    paymentId: uuid('payment_id').references(() => payments.id, { onDelete: 'set null' }),
    eventType: varchar('event_type', { length: 80 }).notNull(),
    status: paymentWebhookStatusEnum('status').default('RECEIVED').notNull(),
    signatureValid: boolean('signature_valid').default(false).notNull(),
    payload: jsonb('payload').$type<Record<string, unknown>>().notNull(),
    processingNote: text('processing_note'),
    receivedAt: timestamp('received_at', { withTimezone: true }).defaultNow().notNull(),
    processedAt: timestamp('processed_at', { withTimezone: true }),
  },
  (table) => [
    uniqueIndex('payment_webhook_events_provider_key_unique_idx').on(
      table.provider,
      table.eventKey,
    ),
    index('payment_webhook_events_payment_idx').on(table.paymentId, table.receivedAt),
    index('payment_webhook_events_booking_idx').on(table.bookingId, table.receivedAt),
  ],
);
