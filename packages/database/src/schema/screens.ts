import { sql } from 'drizzle-orm';
import {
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

import { branches } from './branches';
import { cinemas } from './cinemas';
import { screenStatusEnum, screenTypeEnum } from './enums';

export interface ScreenPositionConfig {
  centerX: number;
  centerY: number;
  centerZ: number;
  tiltDegrees: number;
  curvatureRadius?: number;
}

export const screens = pgTable(
  'screens',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    branchId: uuid('branch_id')
      .notNull()
      .references(() => branches.id, { onDelete: 'restrict' }),
    cinemaId: uuid('cinema_id')
      .notNull()
      .references(() => cinemas.id, { onDelete: 'restrict' }),
    name: varchar('name', { length: 100 }).notNull(),
    code: varchar('code', { length: 32 }),
    screenNumber: integer('screen_number').notNull(),
    screenType: screenTypeEnum('screen_type').default('STANDARD_2D').notNull(),
    customTypeLabel: varchar('custom_type_label', { length: 64 }),
    description: text('description'),
    orientation: varchar('orientation', { length: 32 }).default('FRONT_CENTER').notNull(),
    screenWidth: numeric('screen_width', { precision: 8, scale: 3 }).notNull(),
    screenHeight: numeric('screen_height', { precision: 8, scale: 3 }).notNull(),
    screenPositionConfig: jsonb('screen_position_config').$type<ScreenPositionConfig>().notNull(),
    defaultTurnaroundMinutes: integer('default_turnaround_minutes').default(20).notNull(),
    status: screenStatusEnum('status').default('ACTIVE').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    unique('screens_id_branch_unique').on(table.id, table.branchId),
    uniqueIndex('screens_cinema_number_unique_idx').on(table.cinemaId, table.screenNumber),
    uniqueIndex('screens_cinema_code_unique_idx')
      .on(table.cinemaId, table.code)
      .where(sql`${table.code} IS NOT NULL`),
    foreignKey({
      name: 'screens_cinema_branch_fk',
      columns: [table.cinemaId, table.branchId],
      foreignColumns: [cinemas.id, cinemas.branchId],
    }).onDelete('restrict'),
    index('screens_branch_status_idx').on(table.branchId, table.status),
    check('screens_number_positive_chk', sql`${table.screenNumber} > 0`),
    check('screens_width_positive_chk', sql`${table.screenWidth} > 0`),
    check('screens_height_positive_chk', sql`${table.screenHeight} > 0`),
    check('screens_turnaround_nonnegative_chk', sql`${table.defaultTurnaroundMinutes} >= 0`),
  ],
);
