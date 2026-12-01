import { index, pgTable, timestamp, uniqueIndex, uuid, varchar } from 'drizzle-orm/pg-core';

import { branches } from './branches';
import { employeeStatusEnum } from './enums';
import { users } from './users';

export const branchEmployees = pgTable(
  'branch_employees',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    branchId: uuid('branch_id')
      .notNull()
      .references(() => branches.id, { onDelete: 'restrict' }),
    employeeCode: varchar('employee_code', { length: 32 }).notNull(),
    jobTitle: varchar('job_title', { length: 100 }),
    employeeStatus: employeeStatusEnum('employee_status').default('ACTIVE').notNull(),
    assignedAt: timestamp('assigned_at', { withTimezone: true }).defaultNow().notNull(),
    terminatedAt: timestamp('terminated_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    uniqueIndex('branch_employees_user_branch_unique_idx').on(table.userId, table.branchId),
    uniqueIndex('branch_employees_branch_code_unique_idx').on(table.branchId, table.employeeCode),
    index('branch_employees_branch_status_idx').on(table.branchId, table.employeeStatus),
  ],
);
