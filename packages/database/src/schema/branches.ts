import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  text,
  time,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

import { branchStatusEnum } from './enums';
import { users } from './users';

export const branches = pgTable(
  'branches',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    name: varchar('name', { length: 150 }).notNull(),
    code: varchar('code', { length: 32 }).notNull(),
    slug: varchar('slug', { length: 160 }).notNull(),
    description: text('description'),
    logoUrl: text('logo_url'),
    address: text('address').notNull(),
    area: varchar('area', { length: 100 }),
    city: varchar('city', { length: 100 }).notNull(),
    stateDivision: varchar('state_division', { length: 100 }),
    country: varchar('country', { length: 100 }).notNull(),
    postalCode: varchar('postal_code', { length: 24 }),
    phone: varchar('phone', { length: 32 }),
    alternativePhone: varchar('alternative_phone', { length: 32 }),
    email: varchar('email', { length: 255 }),
    website: varchar('website', { length: 255 }),
    latitude: numeric('latitude', { precision: 9, scale: 6 }),
    longitude: numeric('longitude', { precision: 9, scale: 6 }),
    openingTime: time('opening_time').notNull(),
    closingTime: time('closing_time').notNull(),
    operatingDays: text('operating_days')
      .array()
      .default(sql`ARRAY['MON','TUE','WED','THU','FRI','SAT','SUN']::text[]`)
      .notNull(),
    timezone: varchar('timezone', { length: 64 }).notNull(),
    currency: varchar('currency', { length: 3 }).default('USD').notNull(),
    managerUserId: uuid('manager_user_id').references(() => users.id, { onDelete: 'set null' }),
    status: branchStatusEnum('status').default('ACTIVE').notNull(),
    archivedAt: timestamp('archived_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    uniqueIndex('branches_code_unique_idx').on(table.code),
    uniqueIndex('branches_slug_unique_idx').on(table.slug),
    index('branches_status_idx').on(table.status),
    index('branches_city_country_idx').on(table.city, table.country),
    check(
      'branches_latitude_range_chk',
      sql`${table.latitude} IS NULL OR (${table.latitude} >= -90 AND ${table.latitude} <= 90)`,
    ),
    check(
      'branches_longitude_range_chk',
      sql`${table.longitude} IS NULL OR (${table.longitude} >= -180 AND ${table.longitude} <= 180)`,
    ),
  ],
);

export const branchSettings = pgTable(
  'branch_settings',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    branchId: uuid('branch_id')
      .notNull()
      .references(() => branches.id, { onDelete: 'cascade' }),
    defaultHoldDurationSeconds: integer('default_hold_duration_seconds').default(600).notNull(),
    maxSeatsPerBooking: integer('max_seats_per_booking').default(10).notNull(),
    allowPosOverbookOverride: boolean('allow_pos_overbook_override').default(false).notNull(),
    taxRatePercent: numeric('tax_rate_percent', { precision: 5, scale: 2 })
      .default('0.00')
      .notNull(),
    serviceFeeAmount: numeric('service_fee_amount', { precision: 10, scale: 2 })
      .default('0.00')
      .notNull(),
    receiptFooterText: text('receipt_footer_text'),
    entryOpenMinutesBefore: integer('entry_open_minutes_before').default(45).notNull(),
    entryCloseMinutesAfterStart: integer('entry_close_minutes_after_start'),
    entryInstructions: text('entry_instructions'),
    metadata: jsonb('metadata').$type<Record<string, unknown>>(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    uniqueIndex('branch_settings_branch_id_unique_idx').on(table.branchId),
    check('branch_settings_hold_duration_chk', sql`${table.defaultHoldDurationSeconds} > 0`),
    check('branch_settings_max_seats_chk', sql`${table.maxSeatsPerBooking} > 0`),
    check(
      'branch_settings_tax_rate_chk',
      sql`${table.taxRatePercent} >= 0 AND ${table.taxRatePercent} <= 100`,
    ),
    check('branch_settings_service_fee_chk', sql`${table.serviceFeeAmount} >= 0`),
    check('branch_settings_entry_open_chk', sql`${table.entryOpenMinutesBefore} >= 0`),
    check(
      'branch_settings_entry_close_chk',
      sql`${table.entryCloseMinutesAfterStart} IS NULL OR ${table.entryCloseMinutesAfterStart} >= 0`,
    ),
  ],
);
