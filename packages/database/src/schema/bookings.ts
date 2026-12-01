import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  foreignKey,
  index,
  jsonb,
  numeric,
  pgTable,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

import { branches } from './branches';
import { bookingChannelEnum, bookingStatusEnum, paymentStatusEnum } from './enums';
import { cashierShifts, posTerminals } from './operations';
import { showtimes } from './showtimes';
import { users } from './users';

export const bookings = pgTable(
  'bookings',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    bookingReference: varchar('booking_reference', { length: 32 }).notNull(),
    receiptNumber: varchar('receipt_number', { length: 40 }),
    holdGroupId: uuid('hold_group_id'),
    customerId: uuid('customer_id').references(() => users.id, { onDelete: 'restrict' }),
    soldByEmployeeId: uuid('sold_by_employee_id').references(() => users.id, {
      onDelete: 'restrict',
    }),
    terminalId: uuid('terminal_id').references(() => posTerminals.id, { onDelete: 'restrict' }),
    cashierShiftId: uuid('cashier_shift_id').references(() => cashierShifts.id, {
      onDelete: 'restrict',
    }),
    posNotes: text('pos_notes'),
    branchId: uuid('branch_id')
      .notNull()
      .references(() => branches.id, { onDelete: 'restrict' }),
    showtimeId: uuid('showtime_id')
      .notNull()
      .references(() => showtimes.id, { onDelete: 'restrict' }),
    channel: bookingChannelEnum('channel').notNull(),
    status: bookingStatusEnum('status').default('PENDING').notNull(),
    paymentStatusSnapshot: paymentStatusEnum('payment_status_snapshot')
      .default('PENDING')
      .notNull(),
    subtotal: numeric('subtotal', { precision: 12, scale: 2 }).notNull(),
    discountAmount: numeric('discount_amount', { precision: 12, scale: 2 })
      .default('0.00')
      .notNull(),
    serviceFeeAmount: numeric('service_fee_amount', { precision: 12, scale: 2 })
      .default('0.00')
      .notNull(),
    taxAmount: numeric('tax_amount', { precision: 12, scale: 2 }).default('0.00').notNull(),
    totalAmount: numeric('total_amount', { precision: 12, scale: 2 }).notNull(),
    currency: varchar('currency', { length: 3 }).default('USD').notNull(),
    customerNameSnapshot: varchar('customer_name_snapshot', { length: 200 }),
    customerEmailSnapshot: varchar('customer_email_snapshot', { length: 255 }),
    customerPhoneSnapshot: varchar('customer_phone_snapshot', { length: 32 }),
    movieIdSnapshot: uuid('movie_id_snapshot'),
    movieTitleSnapshot: varchar('movie_title_snapshot', { length: 255 }),
    posterUrlSnapshot: text('poster_url_snapshot'),
    branchNameSnapshot: varchar('branch_name_snapshot', { length: 150 }),
    branchTimezoneSnapshot: varchar('branch_timezone_snapshot', { length: 64 }),
    cinemaNameSnapshot: varchar('cinema_name_snapshot', { length: 150 }),
    screenNameSnapshot: varchar('screen_name_snapshot', { length: 120 }),
    layoutVersionIdSnapshot: uuid('layout_version_id_snapshot'),
    showtimeStartSnapshot: timestamp('showtime_start_snapshot', { withTimezone: true }),
    showtimeEndSnapshot: timestamp('showtime_end_snapshot', { withTimezone: true }),
    priceBreakdownSnapshot: jsonb('price_breakdown_snapshot').$type<Record<string, unknown>>(),
    cancellationPolicySnapshot: jsonb('cancellation_policy_snapshot').$type<
      Record<string, unknown>
    >(),
    requiresManualReview: boolean('requires_manual_review').default(false).notNull(),
    reconciliationNote: text('reconciliation_note'),
    expiresAt: timestamp('expires_at', { withTimezone: true }),
    confirmedAt: timestamp('confirmed_at', { withTimezone: true }),
    cancelledAt: timestamp('cancelled_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    unique('bookings_id_showtime_unique').on(table.id, table.showtimeId),
    unique('bookings_id_branch_unique').on(table.id, table.branchId),
    uniqueIndex('bookings_reference_unique_idx').on(table.bookingReference),
    uniqueIndex('bookings_receipt_number_unique_idx')
      .on(table.receiptNumber)
      .where(sql`${table.receiptNumber} IS NOT NULL`),
    uniqueIndex('bookings_active_hold_group_unique_idx')
      .on(table.holdGroupId)
      .where(
        sql`${table.holdGroupId} IS NOT NULL AND ${table.status} NOT IN ('FAILED', 'EXPIRED', 'CANCELLED')`,
      ),
    foreignKey({
      name: 'bookings_showtime_branch_fk',
      columns: [table.showtimeId, table.branchId],
      foreignColumns: [showtimes.id, showtimes.branchId],
    }).onDelete('restrict'),
    index('bookings_customer_created_idx').on(table.customerId, table.createdAt),
    index('bookings_branch_created_idx').on(table.branchId, table.createdAt),
    index('bookings_status_created_idx').on(table.status, table.createdAt),
    index('bookings_branch_status_idx').on(table.branchId, table.status),
    index('bookings_showtime_status_idx').on(table.showtimeId, table.status),
    index('bookings_channel_status_idx').on(table.channel, table.status),
    index('bookings_pending_expires_idx').on(table.status, table.expiresAt),
    check('bookings_subtotal_nonnegative_chk', sql`${table.subtotal} >= 0`),
    check('bookings_discount_nonnegative_chk', sql`${table.discountAmount} >= 0`),
    check('bookings_service_fee_nonnegative_chk', sql`${table.serviceFeeAmount} >= 0`),
    check('bookings_tax_nonnegative_chk', sql`${table.taxAmount} >= 0`),
    check('bookings_total_nonnegative_chk', sql`${table.totalAmount} >= 0`),
  ],
);

export const bookingStatusHistory = pgTable(
  'booking_status_history',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    bookingId: uuid('booking_id')
      .notNull()
      .references(() => bookings.id, { onDelete: 'cascade' }),
    fromStatus: bookingStatusEnum('from_status'),
    toStatus: bookingStatusEnum('to_status').notNull(),
    actorType: varchar('actor_type', { length: 32 }).default('SYSTEM').notNull(),
    changedByUserId: uuid('changed_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    reason: text('reason'),
    correlationId: varchar('correlation_id', { length: 128 }),
    metadata: jsonb('metadata').$type<Record<string, unknown>>(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('booking_status_history_booking_created_idx').on(table.bookingId, table.createdAt),
  ],
);
