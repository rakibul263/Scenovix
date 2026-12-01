import {
  index,
  pgTable,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

import { branches } from './branches';
import { cinemaStatusEnum } from './enums';

export const cinemas = pgTable(
  'cinemas',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    branchId: uuid('branch_id')
      .notNull()
      .references(() => branches.id, { onDelete: 'restrict' }),
    name: varchar('name', { length: 150 }).notNull(),
    code: varchar('code', { length: 32 }).notNull(),
    locationWithinBranch: varchar('location_within_branch', { length: 150 }),
    description: text('description'),
    status: cinemaStatusEnum('status').default('ACTIVE').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    unique('cinemas_id_branch_unique').on(table.id, table.branchId),
    uniqueIndex('cinemas_branch_code_unique_idx').on(table.branchId, table.code),
    uniqueIndex('cinemas_branch_name_unique_idx').on(table.branchId, table.name),
    index('cinemas_branch_status_idx').on(table.branchId, table.status),
  ],
);
