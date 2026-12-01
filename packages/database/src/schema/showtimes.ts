import { sql } from 'drizzle-orm';
import {
  check,
  foreignKey,
  index,
  integer,
  numeric,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

import { branches } from './branches';
import { showtimeStatusEnum } from './enums';
import { movies } from './movies';
import { screens } from './screens';
import { screenLayoutVersions } from './seating';

export const showtimes = pgTable(
  'showtimes',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    movieId: uuid('movie_id')
      .notNull()
      .references(() => movies.id, { onDelete: 'restrict' }),
    branchId: uuid('branch_id')
      .notNull()
      .references(() => branches.id, { onDelete: 'restrict' }),
    screenId: uuid('screen_id')
      .notNull()
      .references(() => screens.id, { onDelete: 'restrict' }),
    layoutVersionId: uuid('layout_version_id')
      .notNull()
      .references(() => screenLayoutVersions.id, { onDelete: 'restrict' }),
    startTime: timestamp('start_time', { withTimezone: true }).notNull(),
    endTime: timestamp('end_time', { withTimezone: true }).notNull(),
    // Includes screen/configured turnaround interval; enforced via GiST exclusion constraint in SQL migration.
    turnaroundEndsAt: timestamp('turnaround_ends_at', { withTimezone: true }).notNull(),
    turnaroundMinutes: integer('turnaround_minutes').default(20).notNull(),
    language: varchar('language', { length: 64 }).notNull(),
    subtitleLanguage: varchar('subtitle_language', { length: 64 }),
    basePrice: numeric('base_price', { precision: 12, scale: 2 }),
    pricingCurrency: varchar('pricing_currency', { length: 3 }),
    pricingPresetName: varchar('pricing_preset_name', { length: 120 }),
    notes: text('notes'),
    inventoryVersion: integer('inventory_version').default(0).notNull(),
    status: showtimeStatusEnum('status').default('SCHEDULED').notNull(),
    publishedAt: timestamp('published_at', { withTimezone: true }),
    cancelledAt: timestamp('cancelled_at', { withTimezone: true }),
    cancellationReason: text('cancellation_reason'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    unique('showtimes_id_layout_unique').on(table.id, table.layoutVersionId),
    unique('showtimes_id_branch_unique').on(table.id, table.branchId),
    foreignKey({
      name: 'showtimes_screen_branch_fk',
      columns: [table.screenId, table.branchId],
      foreignColumns: [screens.id, screens.branchId],
    }).onDelete('restrict'),
    foreignKey({
      name: 'showtimes_layout_screen_fk',
      columns: [table.layoutVersionId, table.screenId],
      foreignColumns: [screenLayoutVersions.id, screenLayoutVersions.screenId],
    }).onDelete('restrict'),
    index('showtimes_branch_start_idx').on(table.branchId, table.startTime),
    index('showtimes_movie_start_idx').on(table.movieId, table.startTime),
    index('showtimes_screen_start_idx').on(table.screenId, table.startTime),
    index('showtimes_status_start_idx').on(table.status, table.startTime),
    check('showtimes_end_after_start_chk', sql`${table.endTime} > ${table.startTime}`),
    check('showtimes_turnaround_after_end_chk', sql`${table.turnaroundEndsAt} >= ${table.endTime}`),
    check('showtimes_turnaround_minutes_nonnegative_chk', sql`${table.turnaroundMinutes} >= 0`),
    check(
      'showtimes_base_price_nonnegative_chk',
      sql`${table.basePrice} IS NULL OR ${table.basePrice} >= 0`,
    ),
  ],
);
