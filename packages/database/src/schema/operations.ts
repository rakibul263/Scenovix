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
import {
  cashierShiftStatusEnum,
  posCashAdjustmentTypeEnum,
  reconciliationStatusEnum,
  shiftApprovalStatusEnum,
} from './enums';
import { users } from './users';

export const posTerminals = pgTable(
  'pos_terminals',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    branchId: uuid('branch_id')
      .notNull()
      .references(() => branches.id, { onDelete: 'restrict' }),
    terminalCode: varchar('terminal_code', { length: 32 }).notNull(),
    name: varchar('name', { length: 100 }).notNull(),
    isActive: boolean('is_active').default(true).notNull(),
    allowConcurrentShifts: boolean('allow_concurrent_shifts').default(false).notNull(),
    printerConfig: jsonb('printer_config').$type<{
      paperWidth?: '80mm' | '58mm' | 'A4';
      footerNote?: string;
    }>(),
    deviceMetadata: jsonb('device_metadata').$type<Record<string, unknown>>(),
    lastHeartbeatAt: timestamp('last_heartbeat_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    unique('pos_terminals_id_branch_unique').on(table.id, table.branchId),
    uniqueIndex('pos_terminals_branch_code_unique_idx').on(table.branchId, table.terminalCode),
  ],
);

export const cashierShifts = pgTable(
  'cashier_shifts',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    branchId: uuid('branch_id')
      .notNull()
      .references(() => branches.id, { onDelete: 'restrict' }),
    terminalId: uuid('terminal_id')
      .notNull()
      .references(() => posTerminals.id, { onDelete: 'restrict' }),
    employeeId: uuid('employee_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    status: cashierShiftStatusEnum('status').default('OPEN').notNull(),
    openingCashBalance: numeric('opening_cash_balance', { precision: 12, scale: 2 }).notNull(),
    closingCashBalance: numeric('closing_cash_balance', { precision: 12, scale: 2 }),
    cashSalesTotal: numeric('cash_sales_total', { precision: 12, scale: 2 })
      .default('0.00')
      .notNull(),
    cardSalesTotal: numeric('card_sales_total', { precision: 12, scale: 2 })
      .default('0.00')
      .notNull(),
    mobileSalesTotal: numeric('mobile_sales_total', { precision: 12, scale: 2 })
      .default('0.00')
      .notNull(),
    otherSalesTotal: numeric('other_sales_total', { precision: 12, scale: 2 })
      .default('0.00')
      .notNull(),
    cashRefundsTotal: numeric('cash_refunds_total', { precision: 12, scale: 2 })
      .default('0.00')
      .notNull(),
    cashAdjustmentsTotal: numeric('cash_adjustments_total', { precision: 12, scale: 2 })
      .default('0.00')
      .notNull(),
    transactionCount: integer('transaction_count').default(0).notNull(),
    currency: varchar('currency', { length: 3 }).default('USD').notNull(),
    openingNotes: text('opening_notes'),
    closingNotes: text('closing_notes'),
    approvalStatus: shiftApprovalStatusEnum('approval_status').default('NOT_REQUIRED').notNull(),
    approvedByUserId: uuid('approved_by_user_id').references(() => users.id, {
      onDelete: 'restrict',
    }),
    approvedAt: timestamp('approved_at', { withTimezone: true }),
    approvalNotes: text('approval_notes'),
    openedAt: timestamp('opened_at', { withTimezone: true }).defaultNow().notNull(),
    closedAt: timestamp('closed_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    unique('cashier_shifts_id_branch_unique').on(table.id, table.branchId),
    uniqueIndex('cashier_shifts_employee_open_unique_idx')
      .on(table.employeeId, table.branchId)
      .where(sql`${table.status} = 'OPEN'`),
    foreignKey({
      name: 'cashier_shifts_terminal_branch_fk',
      columns: [table.terminalId, table.branchId],
      foreignColumns: [posTerminals.id, posTerminals.branchId],
    }).onDelete('restrict'),
    index('cashier_shifts_branch_status_idx').on(table.branchId, table.status),
    index('cashier_shifts_branch_opened_idx').on(table.branchId, table.openedAt),
    index('cashier_shifts_employee_opened_idx').on(table.employeeId, table.openedAt),
    check('cashier_shifts_opening_nonnegative_chk', sql`${table.openingCashBalance} >= 0`),
    check(
      'cashier_shifts_closing_nonnegative_chk',
      sql`${table.closingCashBalance} IS NULL OR ${table.closingCashBalance} >= 0`,
    ),
    check('cashier_shifts_sales_nonnegative_chk', sql`${table.cashSalesTotal} >= 0`),
    check('cashier_shifts_refunds_nonnegative_chk', sql`${table.cashRefundsTotal} >= 0`),
  ],
);

export const posCashAdjustments = pgTable(
  'pos_cash_adjustments',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    shiftId: uuid('shift_id')
      .notNull()
      .references(() => cashierShifts.id, { onDelete: 'restrict' }),
    branchId: uuid('branch_id')
      .notNull()
      .references(() => branches.id, { onDelete: 'restrict' }),
    createdByUserId: uuid('created_by_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    adjustmentType: posCashAdjustmentTypeEnum('adjustment_type').notNull(),
    signedAmount: numeric('signed_amount', { precision: 12, scale: 2 }).notNull(),
    currency: varchar('currency', { length: 3 }).default('USD').notNull(),
    reason: text('reason').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    foreignKey({
      name: 'pos_cash_adjustments_shift_branch_fk',
      columns: [table.shiftId, table.branchId],
      foreignColumns: [cashierShifts.id, cashierShifts.branchId],
    }).onDelete('restrict'),
    index('pos_cash_adjustments_shift_created_idx').on(table.shiftId, table.createdAt),
  ],
);

export const cashReconciliations = pgTable(
  'cash_reconciliations',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    shiftId: uuid('shift_id')
      .notNull()
      .references(() => cashierShifts.id, { onDelete: 'restrict' }),
    branchId: uuid('branch_id')
      .notNull()
      .references(() => branches.id, { onDelete: 'restrict' }),
    reconciledBy: uuid('reconciled_by')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    expectedCash: numeric('expected_cash', { precision: 12, scale: 2 }).notNull(),
    actualCash: numeric('actual_cash', { precision: 12, scale: 2 }).notNull(),
    difference: numeric('difference', { precision: 12, scale: 2 }).notNull(),
    currency: varchar('currency', { length: 3 }).default('USD').notNull(),
    status: reconciliationStatusEnum('status').notNull(),
    notes: text('notes'),
    reconciledAt: timestamp('reconciled_at', { withTimezone: true }).defaultNow().notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('cash_reconciliations_shift_unique_idx').on(table.shiftId),
    foreignKey({
      name: 'cash_reconciliations_shift_branch_fk',
      columns: [table.shiftId, table.branchId],
      foreignColumns: [cashierShifts.id, cashierShifts.branchId],
    }).onDelete('restrict'),
    index('cash_reconciliations_branch_reconciled_idx').on(table.branchId, table.reconciledAt),
    check('cash_reconciliations_actual_nonnegative_chk', sql`${table.actualCash} >= 0`),
  ],
);

export const posReceiptPrints = pgTable(
  'pos_receipt_prints',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    bookingId: uuid('booking_id')
      .notNull()
      .references(() => bookings.id, { onDelete: 'restrict' }),
    branchId: uuid('branch_id')
      .notNull()
      .references(() => branches.id, { onDelete: 'restrict' }),
    terminalId: uuid('terminal_id').references(() => posTerminals.id, { onDelete: 'set null' }),
    printedByUserId: uuid('printed_by_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    copyNumber: integer('copy_number').default(1).notNull(),
    isReprint: boolean('is_reprint').default(false).notNull(),
    paperWidth: varchar('paper_width', { length: 16 }).default('80mm').notNull(),
    reason: text('reason'),
    printedAt: timestamp('printed_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('pos_receipt_prints_booking_idx').on(table.bookingId, table.printedAt),
    index('pos_receipt_prints_branch_idx').on(table.branchId, table.printedAt),
  ],
);

export const employeeActivityLogs = pgTable(
  'employee_activity_logs',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    branchId: uuid('branch_id').references(() => branches.id, { onDelete: 'restrict' }),
    employeeUserId: uuid('employee_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    terminalId: uuid('terminal_id').references(() => posTerminals.id, { onDelete: 'set null' }),
    action: varchar('action', { length: 120 }).notNull(),
    entityType: varchar('entity_type', { length: 80 }).notNull(),
    entityId: uuid('entity_id'),
    details: jsonb('details').$type<Record<string, unknown>>(),
    ipAddress: varchar('ip_address', { length: 64 }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('employee_activity_logs_branch_created_idx').on(table.branchId, table.createdAt),
    index('employee_activity_logs_employee_created_idx').on(table.employeeUserId, table.createdAt),
  ],
);
