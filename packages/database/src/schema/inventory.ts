import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  foreignKey,
  index,
  integer,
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

import { bookings } from './bookings';
import { branches } from './branches';
import { bookingChannelEnum, seatAllocationStatusEnum, seatHoldStatusEnum } from './enums';
import { seatCategories, seatingSections, seatRows, seats } from './seating';
import { showtimes } from './showtimes';
import { users } from './users';

export const showtimeSeats = pgTable(
  'showtime_seats',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    showtimeId: uuid('showtime_id')
      .notNull()
      .references(() => showtimes.id, { onDelete: 'restrict' }),
    layoutVersionId: uuid('layout_version_id').notNull(),
    seatId: uuid('seat_id')
      .notNull()
      .references(() => seats.id, { onDelete: 'restrict' }),
    sectionId: uuid('section_id').references(() => seatingSections.id, { onDelete: 'restrict' }),
    rowId: uuid('row_id').references(() => seatRows.id, { onDelete: 'restrict' }),
    categoryId: uuid('category_id').references(() => seatCategories.id, { onDelete: 'restrict' }),
    seatLabelSnapshot: varchar('seat_label_snapshot', { length: 32 }),
    sectionNameSnapshot: varchar('section_name_snapshot', { length: 100 }),
    rowLabelSnapshot: varchar('row_label_snapshot', { length: 16 }),
    seatNumberSnapshot: integer('seat_number_snapshot'),
    xPositionSnapshot: numeric('x_position_snapshot', { precision: 8, scale: 4 }),
    yPositionSnapshot: numeric('y_position_snapshot', { precision: 8, scale: 4 }),
    isAccessibleSnapshot: boolean('is_accessible_snapshot').default(false).notNull(),
    status: seatAllocationStatusEnum('status').default('AVAILABLE').notNull(),
    price: numeric('price', { precision: 12, scale: 2 }).notNull(),
    currency: varchar('currency', { length: 3 }).default('USD').notNull(),
    blockReason: text('block_reason'),
    blockedByUserId: uuid('blocked_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    blockedAt: timestamp('blocked_at', { withTimezone: true }),
    version: integer('version').default(1).notNull(),
    bookingId: uuid('booking_id').references(() => bookings.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    unique('showtime_seats_id_showtime_seat_unique').on(table.id, table.showtimeId, table.seatId),
    uniqueIndex('showtime_seats_showtime_seat_unique_idx').on(table.showtimeId, table.seatId),
    foreignKey({
      name: 'showtime_seats_showtime_layout_fk',
      columns: [table.showtimeId, table.layoutVersionId],
      foreignColumns: [showtimes.id, showtimes.layoutVersionId],
    }).onDelete('restrict'),
    foreignKey({
      name: 'showtime_seats_seat_layout_fk',
      columns: [table.seatId, table.layoutVersionId],
      foreignColumns: [seats.id, seats.layoutVersionId],
    }).onDelete('restrict'),
    foreignKey({
      name: 'showtime_seats_booking_showtime_fk',
      columns: [table.bookingId, table.showtimeId],
      foreignColumns: [bookings.id, bookings.showtimeId],
    }).onDelete('set null'),
    index('showtime_seats_showtime_status_idx').on(table.showtimeId, table.status),
    index('showtime_seats_booking_id_idx').on(table.bookingId),
    check('showtime_seats_price_nonnegative_chk', sql`${table.price} >= 0`),
    check('showtime_seats_version_positive_chk', sql`${table.version} >= 1`),
  ],
);

/**
 * Active seat holds use `released_at IS NULL` as an immutable partial unique index
 * predicate instead of `NOW()`, because PostgreSQL index predicates must be immutable.
 * Expired holds are reclaimed atomically inside row-locked transactions or workers
 * by setting `status = 'EXPIRED'` and `released_at = NOW()`.
 */
export const seatHolds = pgTable(
  'seat_holds',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    holdGroupId: uuid('hold_group_id').defaultRandom().notNull(),
    showtimeId: uuid('showtime_id')
      .notNull()
      .references(() => showtimes.id, { onDelete: 'cascade' }),
    seatId: uuid('seat_id')
      .notNull()
      .references(() => seats.id, { onDelete: 'restrict' }),
    showtimeSeatId: uuid('showtime_seat_id')
      .notNull()
      .references(() => showtimeSeats.id, { onDelete: 'cascade' }),
    branchId: uuid('branch_id').references(() => branches.id, { onDelete: 'restrict' }),
    actorUserId: uuid('actor_user_id').references(() => users.id, { onDelete: 'set null' }),
    customerId: uuid('customer_id').references(() => users.id, { onDelete: 'set null' }),
    heldByEmployeeId: uuid('held_by_employee_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    channel: bookingChannelEnum('channel').default('ONLINE').notNull(),
    status: seatHoldStatusEnum('status').default('ACTIVE').notNull(),
    bookingId: uuid('booking_id').references(() => bookings.id, { onDelete: 'set null' }),
    holdToken: varchar('hold_token', { length: 128 }).notNull(),
    tokenHash: varchar('token_hash', { length: 128 }),
    extensionCount: integer('extension_count').default(0).notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    maxExpiresAt: timestamp('max_expires_at', { withTimezone: true }),
    releasedAt: timestamp('released_at', { withTimezone: true }),
    consumedAt: timestamp('consumed_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    uniqueIndex('seat_holds_active_showtime_seat_unique_idx')
      .on(table.showtimeId, table.seatId)
      .where(sql`${table.releasedAt} IS NULL`),
    foreignKey({
      name: 'seat_holds_showtime_seat_consistency_fk',
      columns: [table.showtimeSeatId, table.showtimeId, table.seatId],
      foreignColumns: [showtimeSeats.id, showtimeSeats.showtimeId, showtimeSeats.seatId],
    }).onDelete('cascade'),
    index('seat_holds_showtime_idx').on(table.showtimeId),
    index('seat_holds_seat_idx').on(table.seatId),
    index('seat_holds_expires_at_idx').on(table.expiresAt),
    index('seat_holds_status_expires_idx').on(table.status, table.expiresAt),
    index('seat_holds_group_idx').on(table.holdGroupId),
    index('seat_holds_actor_status_idx').on(table.actorUserId, table.status),
    index('seat_holds_customer_idx').on(table.customerId),
    check('seat_holds_expiry_after_create_chk', sql`${table.expiresAt} > ${table.createdAt}`),
    check('seat_holds_extension_nonnegative_chk', sql`${table.extensionCount} >= 0`),
  ],
);

export const inventoryIdempotencyKeys = pgTable(
  'inventory_idempotency_keys',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    actorUserId: uuid('actor_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    operation: varchar('operation', { length: 64 }).notNull(),
    idempotencyKey: varchar('idempotency_key', { length: 128 }).notNull(),
    requestHash: varchar('request_hash', { length: 64 }).notNull(),
    responseStatus: integer('response_status').notNull(),
    responseBody: jsonb('response_body').$type<unknown>().notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('inventory_idem_actor_op_key_unique_idx').on(
      table.actorUserId,
      table.operation,
      table.idempotencyKey,
    ),
    index('inventory_idem_expires_idx').on(table.expiresAt),
  ],
);
