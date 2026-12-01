CREATE TYPE "public"."pos_cash_adjustment_type" AS ENUM('PAID_IN', 'PAID_OUT', 'SAFE_DROP');--> statement-breakpoint
CREATE TYPE "public"."shift_approval_status" AS ENUM('NOT_REQUIRED', 'PENDING_APPROVAL', 'APPROVED', 'REJECTED');--> statement-breakpoint
CREATE TABLE "pos_cash_adjustments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"shift_id" uuid NOT NULL,
	"branch_id" uuid NOT NULL,
	"created_by_user_id" uuid NOT NULL,
	"adjustment_type" "pos_cash_adjustment_type" NOT NULL,
	"signed_amount" numeric(12, 2) NOT NULL,
	"currency" varchar(3) DEFAULT 'USD' NOT NULL,
	"reason" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "pos_receipt_prints" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"booking_id" uuid NOT NULL,
	"branch_id" uuid NOT NULL,
	"terminal_id" uuid,
	"printed_by_user_id" uuid NOT NULL,
	"copy_number" integer DEFAULT 1 NOT NULL,
	"is_reprint" boolean DEFAULT false NOT NULL,
	"paper_width" varchar(16) DEFAULT '80mm' NOT NULL,
	"reason" text,
	"printed_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "cash_reconciliations" DROP CONSTRAINT "cash_reconciliations_expected_nonnegative_chk";--> statement-breakpoint
ALTER TABLE "bookings" ADD COLUMN "receipt_number" varchar(40);--> statement-breakpoint
ALTER TABLE "bookings" ADD COLUMN "terminal_id" uuid;--> statement-breakpoint
ALTER TABLE "bookings" ADD COLUMN "cashier_shift_id" uuid;--> statement-breakpoint
ALTER TABLE "bookings" ADD COLUMN "pos_notes" text;--> statement-breakpoint
ALTER TABLE "cashier_shifts" ADD COLUMN "card_sales_total" numeric(12, 2) DEFAULT '0.00' NOT NULL;--> statement-breakpoint
ALTER TABLE "cashier_shifts" ADD COLUMN "mobile_sales_total" numeric(12, 2) DEFAULT '0.00' NOT NULL;--> statement-breakpoint
ALTER TABLE "cashier_shifts" ADD COLUMN "other_sales_total" numeric(12, 2) DEFAULT '0.00' NOT NULL;--> statement-breakpoint
ALTER TABLE "cashier_shifts" ADD COLUMN "cash_adjustments_total" numeric(12, 2) DEFAULT '0.00' NOT NULL;--> statement-breakpoint
ALTER TABLE "cashier_shifts" ADD COLUMN "transaction_count" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "cashier_shifts" ADD COLUMN "opening_notes" text;--> statement-breakpoint
ALTER TABLE "cashier_shifts" ADD COLUMN "closing_notes" text;--> statement-breakpoint
ALTER TABLE "cashier_shifts" ADD COLUMN "approval_status" "shift_approval_status" DEFAULT 'NOT_REQUIRED' NOT NULL;--> statement-breakpoint
ALTER TABLE "cashier_shifts" ADD COLUMN "approved_by_user_id" uuid;--> statement-breakpoint
ALTER TABLE "cashier_shifts" ADD COLUMN "approved_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "cashier_shifts" ADD COLUMN "approval_notes" text;--> statement-breakpoint
ALTER TABLE "pos_terminals" ADD COLUMN "allow_concurrent_shifts" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "pos_terminals" ADD COLUMN "printer_config" jsonb;--> statement-breakpoint
ALTER TABLE "pos_terminals" ADD COLUMN "device_metadata" jsonb;--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN "cashier_shift_id" uuid;--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN "terminal_id" uuid;--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN "collected_by_employee_id" uuid;--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN "amount_tendered" numeric(12, 2);--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN "change_given" numeric(12, 2);--> statement-breakpoint
ALTER TABLE "pos_cash_adjustments" ADD CONSTRAINT "pos_cash_adjustments_shift_id_cashier_shifts_id_fk" FOREIGN KEY ("shift_id") REFERENCES "public"."cashier_shifts"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pos_cash_adjustments" ADD CONSTRAINT "pos_cash_adjustments_branch_id_branches_id_fk" FOREIGN KEY ("branch_id") REFERENCES "public"."branches"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pos_cash_adjustments" ADD CONSTRAINT "pos_cash_adjustments_created_by_user_id_users_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pos_cash_adjustments" ADD CONSTRAINT "pos_cash_adjustments_shift_branch_fk" FOREIGN KEY ("shift_id","branch_id") REFERENCES "public"."cashier_shifts"("id","branch_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pos_receipt_prints" ADD CONSTRAINT "pos_receipt_prints_booking_id_bookings_id_fk" FOREIGN KEY ("booking_id") REFERENCES "public"."bookings"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pos_receipt_prints" ADD CONSTRAINT "pos_receipt_prints_branch_id_branches_id_fk" FOREIGN KEY ("branch_id") REFERENCES "public"."branches"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pos_receipt_prints" ADD CONSTRAINT "pos_receipt_prints_terminal_id_pos_terminals_id_fk" FOREIGN KEY ("terminal_id") REFERENCES "public"."pos_terminals"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pos_receipt_prints" ADD CONSTRAINT "pos_receipt_prints_printed_by_user_id_users_id_fk" FOREIGN KEY ("printed_by_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "pos_cash_adjustments_shift_created_idx" ON "pos_cash_adjustments" USING btree ("shift_id","created_at");--> statement-breakpoint
CREATE INDEX "pos_receipt_prints_booking_idx" ON "pos_receipt_prints" USING btree ("booking_id","printed_at");--> statement-breakpoint
CREATE INDEX "pos_receipt_prints_branch_idx" ON "pos_receipt_prints" USING btree ("branch_id","printed_at");--> statement-breakpoint
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_terminal_id_pos_terminals_id_fk" FOREIGN KEY ("terminal_id") REFERENCES "public"."pos_terminals"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_cashier_shift_id_cashier_shifts_id_fk" FOREIGN KEY ("cashier_shift_id") REFERENCES "public"."cashier_shifts"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cashier_shifts" ADD CONSTRAINT "cashier_shifts_approved_by_user_id_users_id_fk" FOREIGN KEY ("approved_by_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_cashier_shift_id_cashier_shifts_id_fk" FOREIGN KEY ("cashier_shift_id") REFERENCES "public"."cashier_shifts"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_terminal_id_pos_terminals_id_fk" FOREIGN KEY ("terminal_id") REFERENCES "public"."pos_terminals"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_collected_by_employee_id_users_id_fk" FOREIGN KEY ("collected_by_employee_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "bookings_receipt_number_unique_idx" ON "bookings" USING btree ("receipt_number") WHERE "bookings"."receipt_number" IS NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "cashier_shifts_employee_open_unique_idx" ON "cashier_shifts" USING btree ("employee_id","branch_id") WHERE "cashier_shifts"."status" = 'OPEN';