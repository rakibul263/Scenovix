import {
  foreignKey,
  index,
  pgTable,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

import { bookingSeats } from './booking-seats';
import { bookings } from './bookings';
import { branches } from './branches';
import { ticketScanResultEnum, ticketStatusEnum, ticketVerificationMethodEnum } from './enums';
import { posTerminals } from './operations';
import { seats } from './seating';
import { showtimes } from './showtimes';
import { users } from './users';

export const tickets = pgTable(
  'tickets',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    ticketNumber: varchar('ticket_number', { length: 40 }).notNull(),
    bookingId: uuid('booking_id')
      .notNull()
      .references(() => bookings.id, { onDelete: 'restrict' }),
    bookingSeatId: uuid('booking_seat_id')
      .notNull()
      .references(() => bookingSeats.id, { onDelete: 'restrict' }),
    customerId: uuid('customer_id').references(() => users.id, { onDelete: 'restrict' }),
    branchId: uuid('branch_id')
      .notNull()
      .references(() => branches.id, { onDelete: 'restrict' }),
    showtimeId: uuid('showtime_id')
      .notNull()
      .references(() => showtimes.id, { onDelete: 'restrict' }),
    seatId: uuid('seat_id')
      .notNull()
      .references(() => seats.id, { onDelete: 'restrict' }),
    qrCodeTokenHash: varchar('qr_code_token_hash', { length: 128 }).notNull(),
    qrCodeCredentialCiphertext: text('qr_code_credential_ciphertext'),
    bookingReferenceSnapshot: varchar('booking_reference_snapshot', { length: 32 }).notNull(),
    guestNameSnapshot: varchar('guest_name_snapshot', { length: 200 }),
    movieTitleSnapshot: varchar('movie_title_snapshot', { length: 255 }).notNull(),
    posterUrlSnapshot: text('poster_url_snapshot'),
    branchNameSnapshot: varchar('branch_name_snapshot', { length: 150 }).notNull(),
    branchTimezoneSnapshot: varchar('branch_timezone_snapshot', { length: 64 }).notNull(),
    cinemaNameSnapshot: varchar('cinema_name_snapshot', { length: 150 }).notNull(),
    screenNameSnapshot: varchar('screen_name_snapshot', { length: 120 }).notNull(),
    showtimeStartSnapshot: timestamp('showtime_start_snapshot', { withTimezone: true }).notNull(),
    showtimeEndSnapshot: timestamp('showtime_end_snapshot', { withTimezone: true }).notNull(),
    seatLabelSnapshot: varchar('seat_label_snapshot', { length: 24 }).notNull(),
    seatCategorySnapshot: varchar('seat_category_snapshot', { length: 80 }).notNull(),
    entryInstructionsSnapshot: text('entry_instructions_snapshot'),
    status: ticketStatusEnum('status').default('ISSUED').notNull(),
    issuedAt: timestamp('issued_at', { withTimezone: true }).defaultNow().notNull(),
    checkedInAt: timestamp('used_at', { withTimezone: true }),
    checkedInByUserId: uuid('checked_in_by_user_id').references(() => users.id, {
      onDelete: 'restrict',
    }),
    checkedInTerminalId: uuid('checked_in_terminal_id').references(() => posTerminals.id, {
      onDelete: 'set null',
    }),
    cancelledAt: timestamp('cancelled_at', { withTimezone: true }),
    refundedAt: timestamp('refunded_at', { withTimezone: true }),
    expiredAt: timestamp('expired_at', { withTimezone: true }),
    voidedAt: timestamp('voided_at', { withTimezone: true }),
    revocationReason: text('revocation_reason'),
    credentialRevokedAt: timestamp('credential_revoked_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    unique('tickets_id_branch_unique').on(table.id, table.branchId),
    uniqueIndex('tickets_ticket_number_unique_idx').on(table.ticketNumber),
    uniqueIndex('tickets_booking_seat_unique_idx').on(table.bookingSeatId),
    uniqueIndex('tickets_qr_hash_unique_idx').on(table.qrCodeTokenHash),
    foreignKey({
      name: 'tickets_booking_branch_fk',
      columns: [table.bookingId, table.branchId],
      foreignColumns: [bookings.id, bookings.branchId],
    }).onDelete('restrict'),
    foreignKey({
      name: 'tickets_booking_showtime_fk',
      columns: [table.bookingId, table.showtimeId],
      foreignColumns: [bookings.id, bookings.showtimeId],
    }).onDelete('restrict'),
    index('tickets_showtime_status_idx').on(table.showtimeId, table.status),
    index('tickets_branch_status_idx').on(table.branchId, table.status),
    index('tickets_customer_issued_idx').on(table.customerId, table.issuedAt),
  ],
);

export const ticketCheckins = pgTable(
  'ticket_checkins',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    ticketId: uuid('ticket_id')
      .notNull()
      .references(() => tickets.id, { onDelete: 'restrict' }),
    branchId: uuid('branch_id')
      .notNull()
      .references(() => branches.id, { onDelete: 'restrict' }),
    scannedBy: uuid('scanned_by')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    terminalId: uuid('terminal_id').references(() => posTerminals.id, { onDelete: 'set null' }),
    verificationMethod: ticketVerificationMethodEnum('verification_method').default('QR').notNull(),
    scannedAt: timestamp('scanned_at', { withTimezone: true }).defaultNow().notNull(),
    deviceReference: varchar('device_reference', { length: 128 }),
    correlationId: varchar('correlation_id', { length: 128 }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('ticket_checkins_ticket_unique_idx').on(table.ticketId),
    foreignKey({
      name: 'ticket_checkins_ticket_branch_fk',
      columns: [table.ticketId, table.branchId],
      foreignColumns: [tickets.id, tickets.branchId],
    }).onDelete('restrict'),
    index('ticket_checkins_branch_scanned_idx').on(table.branchId, table.scannedAt),
  ],
);

export const ticketStatusHistory = pgTable(
  'ticket_status_history',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    ticketId: uuid('ticket_id')
      .notNull()
      .references(() => tickets.id, { onDelete: 'cascade' }),
    branchId: uuid('branch_id')
      .notNull()
      .references(() => branches.id, { onDelete: 'restrict' }),
    fromStatus: ticketStatusEnum('from_status'),
    toStatus: ticketStatusEnum('to_status').notNull(),
    actorType: varchar('actor_type', { length: 32 }).default('SYSTEM').notNull(),
    changedByUserId: uuid('changed_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    reason: text('reason'),
    correlationId: varchar('correlation_id', { length: 128 }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('ticket_status_history_ticket_created_idx').on(table.ticketId, table.createdAt),
  ],
);

export const ticketScanLogs = pgTable(
  'ticket_scan_logs',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    ticketId: uuid('ticket_id').references(() => tickets.id, { onDelete: 'set null' }),
    bookingId: uuid('booking_id').references(() => bookings.id, { onDelete: 'set null' }),
    branchId: uuid('branch_id')
      .notNull()
      .references(() => branches.id, { onDelete: 'restrict' }),
    showtimeId: uuid('showtime_id').references(() => showtimes.id, { onDelete: 'set null' }),
    scannedByUserId: uuid('scanned_by_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    terminalId: uuid('terminal_id').references(() => posTerminals.id, { onDelete: 'set null' }),
    verificationMethod: ticketVerificationMethodEnum('verification_method').notNull(),
    resultCode: ticketScanResultEnum('result_code').notNull(),
    failureReason: text('failure_reason'),
    correlationId: varchar('correlation_id', { length: 128 }),
    scannedAt: timestamp('scanned_at', { withTimezone: true }).defaultNow().notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('ticket_scan_logs_branch_scanned_idx').on(table.branchId, table.scannedAt),
    index('ticket_scan_logs_ticket_scanned_idx').on(table.ticketId, table.scannedAt),
  ],
);
