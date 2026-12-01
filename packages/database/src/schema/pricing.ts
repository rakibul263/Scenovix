import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  index,
  integer,
  numeric,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

import { bookings } from './bookings';
import { branches } from './branches';
import { discountTypeEnum, screenTypeEnum } from './enums';
import { movies } from './movies';
import { seatCategories } from './seating';
import { showtimes } from './showtimes';

export const ticketPricingRules = pgTable(
  'ticket_pricing_rules',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    name: varchar('name', { length: 120 }).notNull(),
    branchId: uuid('branch_id').references(() => branches.id, { onDelete: 'cascade' }),
    screenType: screenTypeEnum('screen_type'),
    showtimeId: uuid('showtime_id').references(() => showtimes.id, { onDelete: 'cascade' }),
    seatCategoryId: uuid('seat_category_id')
      .notNull()
      .references(() => seatCategories.id, { onDelete: 'restrict' }),
    basePrice: numeric('base_price', { precision: 12, scale: 2 }).notNull(),
    categoryAdjustment: numeric('category_adjustment', { precision: 12, scale: 2 })
      .default('0.00')
      .notNull(),
    dayType: varchar('day_type', { length: 32 }).default('ALL').notNull(),
    timeWindow: varchar('time_window', { length: 32 }).default('ALL').notNull(),
    currency: varchar('currency', { length: 3 }).default('USD').notNull(),
    priority: integer('priority').default(0).notNull(),
    validFrom: timestamp('valid_from', { withTimezone: true }),
    validUntil: timestamp('valid_until', { withTimezone: true }),
    isActive: boolean('is_active').default(true).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    index('ticket_pricing_rules_lookup_idx').on(
      table.branchId,
      table.showtimeId,
      table.seatCategoryId,
      table.isActive,
    ),
    check('ticket_pricing_rules_price_nonnegative_chk', sql`${table.basePrice} >= 0`),
    check(
      'ticket_pricing_rules_window_chk',
      sql`${table.validUntil} IS NULL OR ${table.validFrom} IS NULL OR ${table.validUntil} > ${table.validFrom}`,
    ),
  ],
);

export const discounts = pgTable(
  'discounts',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    code: varchar('code', { length: 64 }).notNull(),
    name: varchar('name', { length: 120 }).notNull(),
    description: text('description'),
    branchId: uuid('branch_id').references(() => branches.id, { onDelete: 'cascade' }),
    movieId: uuid('movie_id').references(() => movies.id, { onDelete: 'cascade' }),
    showtimeId: uuid('showtime_id').references(() => showtimes.id, { onDelete: 'cascade' }),
    discountType: discountTypeEnum('discount_type').notNull(),
    discountValue: numeric('discount_value', { precision: 12, scale: 2 }).notNull(),
    maxDiscountAmount: numeric('max_discount_amount', { precision: 12, scale: 2 }),
    minBookingAmount: numeric('min_booking_amount', { precision: 12, scale: 2 })
      .default('0.00')
      .notNull(),
    usageLimit: integer('usage_limit'),
    usageCount: integer('usage_count').default(0).notNull(),
    perUserLimit: integer('per_user_limit'),
    validFrom: timestamp('valid_from', { withTimezone: true }).notNull(),
    validUntil: timestamp('valid_until', { withTimezone: true }).notNull(),
    isActive: boolean('is_active').default(true).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    uniqueIndex('discounts_code_unique_idx').on(sql`upper(${table.code})`),
    index('discounts_branch_active_idx').on(table.branchId, table.isActive),
    check('discounts_value_positive_chk', sql`${table.discountValue} > 0`),
    check('discounts_min_amount_nonnegative_chk', sql`${table.minBookingAmount} >= 0`),
    check('discounts_usage_count_nonnegative_chk', sql`${table.usageCount} >= 0`),
    check('discounts_usage_limit_chk', sql`${table.usageLimit} IS NULL OR ${table.usageLimit} > 0`),
    check('discounts_valid_window_chk', sql`${table.validUntil} > ${table.validFrom}`),
  ],
);

export const bookingDiscounts = pgTable(
  'booking_discounts',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    bookingId: uuid('booking_id')
      .notNull()
      .references(() => bookings.id, { onDelete: 'cascade' }),
    discountId: uuid('discount_id')
      .notNull()
      .references(() => discounts.id, { onDelete: 'restrict' }),
    codeSnapshot: varchar('code_snapshot', { length: 64 }).notNull(),
    discountAmount: numeric('discount_amount', { precision: 12, scale: 2 }).notNull(),
    currency: varchar('currency', { length: 3 }).default('USD').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('booking_discounts_booking_discount_unique_idx').on(
      table.bookingId,
      table.discountId,
    ),
    check('booking_discounts_amount_nonnegative_chk', sql`${table.discountAmount} >= 0`),
  ],
);
