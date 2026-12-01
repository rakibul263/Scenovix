CREATE TYPE "public"."booking_channel" AS ENUM('ONLINE', 'POS');--> statement-breakpoint
CREATE TYPE "public"."booking_status" AS ENUM('PENDING', 'CONFIRMED', 'CANCELLED', 'EXPIRED', 'REFUND_PENDING', 'REFUNDED', 'FAILED');--> statement-breakpoint
CREATE TYPE "public"."branch_status" AS ENUM('ACTIVE', 'INACTIVE', 'MAINTENANCE', 'ARCHIVED');--> statement-breakpoint
CREATE TYPE "public"."cashier_shift_status" AS ENUM('OPEN', 'CLOSED', 'RECONCILED', 'DISCREPANCY');--> statement-breakpoint
CREATE TYPE "public"."cinema_status" AS ENUM('ACTIVE', 'INACTIVE', 'MAINTENANCE', 'ARCHIVED');--> statement-breakpoint
CREATE TYPE "public"."discount_type" AS ENUM('FIXED', 'PERCENTAGE');--> statement-breakpoint
CREATE TYPE "public"."employee_status" AS ENUM('ACTIVE', 'INACTIVE', 'SUSPENDED');--> statement-breakpoint
CREATE TYPE "public"."layout_version_status" AS ENUM('DRAFT', 'PUBLISHED', 'ARCHIVED');--> statement-breakpoint
CREATE TYPE "public"."movie_media_type" AS ENUM('POSTER', 'BANNER', 'TRAILER', 'STILL');--> statement-breakpoint
CREATE TYPE "public"."movie_status" AS ENUM('DRAFT', 'PUBLISHED', 'ARCHIVED');--> statement-breakpoint
CREATE TYPE "public"."notification_channel" AS ENUM('EMAIL', 'SMS', 'IN_APP', 'PUSH');--> statement-breakpoint
CREATE TYPE "public"."payment_method" AS ENUM('CASH', 'CARD', 'BKASH', 'NAGAD', 'STRIPE', 'SSLCOMMERZ', 'OTHER');--> statement-breakpoint
CREATE TYPE "public"."payment_status" AS ENUM('PENDING', 'PROCESSING', 'PAID', 'FAILED', 'CANCELLED', 'PARTIALLY_REFUNDED', 'REFUNDED');--> statement-breakpoint
CREATE TYPE "public"."payment_transaction_type" AS ENUM('AUTHORIZATION', 'CAPTURE', 'CHARGE', 'VOID', 'REFUND');--> statement-breakpoint
CREATE TYPE "public"."reconciliation_status" AS ENUM('BALANCED', 'OVER', 'SHORT', 'RESOLVED');--> statement-breakpoint
CREATE TYPE "public"."refund_status" AS ENUM('PENDING', 'PROCESSING', 'SUCCEEDED', 'FAILED', 'CANCELLED');--> statement-breakpoint
CREATE TYPE "public"."screen_status" AS ENUM('ACTIVE', 'INACTIVE', 'MAINTENANCE');--> statement-breakpoint
CREATE TYPE "public"."screen_type" AS ENUM('STANDARD_2D', 'DIGITAL_3D', 'IMAX', 'DOLBY_ATMOS', 'VIP_LOUNGE', 'FOUR_DX');--> statement-breakpoint
CREATE TYPE "public"."seat_allocation_status" AS ENUM('AVAILABLE', 'HELD', 'BOOKED', 'BLOCKED');--> statement-breakpoint
CREATE TYPE "public"."seat_category" AS ENUM('STANDARD', 'PREMIUM', 'VIP', 'COUPLE', 'ACCESSIBLE');--> statement-breakpoint
CREATE TYPE "public"."seat_status" AS ENUM('ACTIVE', 'BLOCKED', 'REMOVED');--> statement-breakpoint
CREATE TYPE "public"."section_type" AS ENUM('LEFT', 'CENTER', 'RIGHT', 'BALCONY', 'CUSTOM');--> statement-breakpoint
CREATE TYPE "public"."showtime_status" AS ENUM('SCHEDULED', 'ACTIVE', 'COMPLETED', 'CANCELLED');--> statement-breakpoint
CREATE TYPE "public"."ticket_status" AS ENUM('VALID', 'USED', 'CANCELLED', 'REFUNDED');--> statement-breakpoint
CREATE TYPE "public"."user_status" AS ENUM('ACTIVE', 'INACTIVE', 'SUSPENDED', 'PENDING_VERIFICATION');--> statement-breakpoint
CREATE TABLE "audit_logs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"actor_user_id" uuid,
	"branch_id" uuid,
	"action" varchar(120) NOT NULL,
	"resource_type" varchar(80) NOT NULL,
	"resource_id" varchar(128),
	"before_state" jsonb,
	"after_state" jsonb,
	"ip_address" varchar(64),
	"user_agent" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "email_verification_tokens" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"email" varchar(255) NOT NULL,
	"token_hash" varchar(128) NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"consumed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "password_reset_tokens" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"token_hash" varchar(128) NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"consumed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "refresh_tokens" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"token_hash" varchar(128) NOT NULL,
	"token_family_id" uuid NOT NULL,
	"device_info" varchar(255),
	"ip_address" varchar(64),
	"expires_at" timestamp with time zone NOT NULL,
	"revoked_at" timestamp with time zone,
	"replaced_by_token_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "user_credentials" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"password_hash" text NOT NULL,
	"password_algorithm" varchar(32) DEFAULT 'scrypt' NOT NULL,
	"password_updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"failed_login_attempts" integer DEFAULT 0 NOT NULL,
	"locked_until" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "user_credentials_failed_attempts_chk" CHECK ("user_credentials"."failed_login_attempts" >= 0)
);
--> statement-breakpoint
CREATE TABLE "booking_seats" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"booking_id" uuid NOT NULL,
	"showtime_id" uuid NOT NULL,
	"showtime_seat_id" uuid NOT NULL,
	"seat_id" uuid NOT NULL,
	"seat_label_snapshot" varchar(24) NOT NULL,
	"category_name_snapshot" varchar(80) NOT NULL,
	"ticket_price" numeric(12, 2) NOT NULL,
	"currency" varchar(3) DEFAULT 'USD' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "booking_seats_price_nonnegative_chk" CHECK ("booking_seats"."ticket_price" >= 0)
);
--> statement-breakpoint
CREATE TABLE "booking_status_history" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"booking_id" uuid NOT NULL,
	"from_status" "booking_status",
	"to_status" "booking_status" NOT NULL,
	"changed_by_user_id" uuid,
	"reason" text,
	"metadata" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "bookings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"booking_reference" varchar(32) NOT NULL,
	"customer_id" uuid,
	"sold_by_employee_id" uuid,
	"branch_id" uuid NOT NULL,
	"showtime_id" uuid NOT NULL,
	"channel" "booking_channel" NOT NULL,
	"status" "booking_status" DEFAULT 'PENDING' NOT NULL,
	"subtotal" numeric(12, 2) NOT NULL,
	"discount_amount" numeric(12, 2) DEFAULT '0.00' NOT NULL,
	"tax_amount" numeric(12, 2) DEFAULT '0.00' NOT NULL,
	"total_amount" numeric(12, 2) NOT NULL,
	"currency" varchar(3) DEFAULT 'USD' NOT NULL,
	"customer_name_snapshot" varchar(200),
	"customer_email_snapshot" varchar(255),
	"customer_phone_snapshot" varchar(32),
	"expires_at" timestamp with time zone,
	"confirmed_at" timestamp with time zone,
	"cancelled_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "bookings_id_showtime_unique" UNIQUE("id","showtime_id"),
	CONSTRAINT "bookings_id_branch_unique" UNIQUE("id","branch_id"),
	CONSTRAINT "bookings_subtotal_nonnegative_chk" CHECK ("bookings"."subtotal" >= 0),
	CONSTRAINT "bookings_discount_nonnegative_chk" CHECK ("bookings"."discount_amount" >= 0),
	CONSTRAINT "bookings_tax_nonnegative_chk" CHECK ("bookings"."tax_amount" >= 0),
	CONSTRAINT "bookings_total_nonnegative_chk" CHECK ("bookings"."total_amount" >= 0)
);
--> statement-breakpoint
CREATE TABLE "branch_settings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"branch_id" uuid NOT NULL,
	"default_hold_duration_seconds" integer DEFAULT 600 NOT NULL,
	"max_seats_per_booking" integer DEFAULT 10 NOT NULL,
	"allow_pos_overbook_override" boolean DEFAULT false NOT NULL,
	"tax_rate_percent" numeric(5, 2) DEFAULT '0.00' NOT NULL,
	"service_fee_amount" numeric(10, 2) DEFAULT '0.00' NOT NULL,
	"receipt_footer_text" text,
	"metadata" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "branch_settings_hold_duration_chk" CHECK ("branch_settings"."default_hold_duration_seconds" > 0),
	CONSTRAINT "branch_settings_max_seats_chk" CHECK ("branch_settings"."max_seats_per_booking" > 0),
	CONSTRAINT "branch_settings_tax_rate_chk" CHECK ("branch_settings"."tax_rate_percent" >= 0 AND "branch_settings"."tax_rate_percent" <= 100),
	CONSTRAINT "branch_settings_service_fee_chk" CHECK ("branch_settings"."service_fee_amount" >= 0)
);
--> statement-breakpoint
CREATE TABLE "branches" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" varchar(150) NOT NULL,
	"code" varchar(32) NOT NULL,
	"slug" varchar(160) NOT NULL,
	"description" text,
	"address" text NOT NULL,
	"city" varchar(100) NOT NULL,
	"country" varchar(100) NOT NULL,
	"postal_code" varchar(24),
	"phone" varchar(32),
	"email" varchar(255),
	"latitude" numeric(9, 6),
	"longitude" numeric(9, 6),
	"opening_time" time NOT NULL,
	"closing_time" time NOT NULL,
	"timezone" varchar(64) NOT NULL,
	"currency" varchar(3) DEFAULT 'USD' NOT NULL,
	"status" "branch_status" DEFAULT 'ACTIVE' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "branches_latitude_range_chk" CHECK ("branches"."latitude" IS NULL OR ("branches"."latitude" >= -90 AND "branches"."latitude" <= 90)),
	CONSTRAINT "branches_longitude_range_chk" CHECK ("branches"."longitude" IS NULL OR ("branches"."longitude" >= -180 AND "branches"."longitude" <= 180))
);
--> statement-breakpoint
CREATE TABLE "cinemas" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"branch_id" uuid NOT NULL,
	"name" varchar(150) NOT NULL,
	"code" varchar(32) NOT NULL,
	"description" text,
	"status" "cinema_status" DEFAULT 'ACTIVE' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "cinemas_id_branch_unique" UNIQUE("id","branch_id")
);
--> statement-breakpoint
CREATE TABLE "branch_employees" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"branch_id" uuid NOT NULL,
	"employee_code" varchar(32) NOT NULL,
	"job_title" varchar(100),
	"employee_status" "employee_status" DEFAULT 'ACTIVE' NOT NULL,
	"assigned_at" timestamp with time zone DEFAULT now() NOT NULL,
	"terminated_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "seat_holds" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"showtime_id" uuid NOT NULL,
	"seat_id" uuid NOT NULL,
	"showtime_seat_id" uuid NOT NULL,
	"customer_id" uuid,
	"held_by_employee_id" uuid,
	"booking_id" uuid,
	"hold_token" varchar(128) NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"released_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "seat_holds_expiry_after_create_chk" CHECK ("seat_holds"."expires_at" > "seat_holds"."created_at")
);
--> statement-breakpoint
CREATE TABLE "showtime_seats" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"showtime_id" uuid NOT NULL,
	"layout_version_id" uuid NOT NULL,
	"seat_id" uuid NOT NULL,
	"status" "seat_allocation_status" DEFAULT 'AVAILABLE' NOT NULL,
	"price" numeric(12, 2) NOT NULL,
	"currency" varchar(3) DEFAULT 'USD' NOT NULL,
	"booking_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "showtime_seats_id_showtime_seat_unique" UNIQUE("id","showtime_id","seat_id"),
	CONSTRAINT "showtime_seats_price_nonnegative_chk" CHECK ("showtime_seats"."price" >= 0)
);
--> statement-breakpoint
CREATE TABLE "genres" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" varchar(80) NOT NULL,
	"slug" varchar(80) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "movie_branches" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"movie_id" uuid NOT NULL,
	"branch_id" uuid NOT NULL,
	"is_available" boolean DEFAULT true NOT NULL,
	"available_from" timestamp with time zone,
	"available_until" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "movie_branches_window_valid_chk" CHECK ("movie_branches"."available_until" IS NULL OR "movie_branches"."available_from" IS NULL OR "movie_branches"."available_until" > "movie_branches"."available_from")
);
--> statement-breakpoint
CREATE TABLE "movie_cast" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"movie_id" uuid NOT NULL,
	"person_name" varchar(150) NOT NULL,
	"character_name" varchar(150),
	"role_type" varchar(64) DEFAULT 'ACTOR' NOT NULL,
	"billing_order" integer DEFAULT 0 NOT NULL,
	"profile_image_url" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "movie_cast_billing_nonnegative_chk" CHECK ("movie_cast"."billing_order" >= 0)
);
--> statement-breakpoint
CREATE TABLE "movie_genres" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"movie_id" uuid NOT NULL,
	"genre_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "movie_media" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"movie_id" uuid NOT NULL,
	"media_type" "movie_media_type" NOT NULL,
	"url" text NOT NULL,
	"alt_text" varchar(255),
	"display_order" integer DEFAULT 0 NOT NULL,
	"is_primary" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "movie_media_order_nonnegative_chk" CHECK ("movie_media"."display_order" >= 0)
);
--> statement-breakpoint
CREATE TABLE "movies" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"title" varchar(255) NOT NULL,
	"slug" varchar(255) NOT NULL,
	"description" text,
	"duration_minutes" integer NOT NULL,
	"release_date" date,
	"language" varchar(64) NOT NULL,
	"supported_languages" text[] DEFAULT ARRAY[]::text[] NOT NULL,
	"age_rating" varchar(16),
	"director" varchar(150),
	"status" "movie_status" DEFAULT 'DRAFT' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "movies_duration_positive_chk" CHECK ("movies"."duration_minutes" > 0)
);
--> statement-breakpoint
CREATE TABLE "notifications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"channel" "notification_channel" NOT NULL,
	"type" varchar(80) NOT NULL,
	"title" varchar(200),
	"payload" jsonb NOT NULL,
	"is_read" boolean DEFAULT false NOT NULL,
	"read_at" timestamp with time zone,
	"sent_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "cash_reconciliations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"shift_id" uuid NOT NULL,
	"branch_id" uuid NOT NULL,
	"reconciled_by" uuid NOT NULL,
	"expected_cash" numeric(12, 2) NOT NULL,
	"actual_cash" numeric(12, 2) NOT NULL,
	"difference" numeric(12, 2) NOT NULL,
	"currency" varchar(3) DEFAULT 'USD' NOT NULL,
	"status" "reconciliation_status" NOT NULL,
	"notes" text,
	"reconciled_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "cash_reconciliations_expected_nonnegative_chk" CHECK ("cash_reconciliations"."expected_cash" >= 0),
	CONSTRAINT "cash_reconciliations_actual_nonnegative_chk" CHECK ("cash_reconciliations"."actual_cash" >= 0)
);
--> statement-breakpoint
CREATE TABLE "cashier_shifts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"branch_id" uuid NOT NULL,
	"terminal_id" uuid NOT NULL,
	"employee_id" uuid NOT NULL,
	"status" "cashier_shift_status" DEFAULT 'OPEN' NOT NULL,
	"opening_cash_balance" numeric(12, 2) NOT NULL,
	"closing_cash_balance" numeric(12, 2),
	"cash_sales_total" numeric(12, 2) DEFAULT '0.00' NOT NULL,
	"cash_refunds_total" numeric(12, 2) DEFAULT '0.00' NOT NULL,
	"currency" varchar(3) DEFAULT 'USD' NOT NULL,
	"opened_at" timestamp with time zone DEFAULT now() NOT NULL,
	"closed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "cashier_shifts_id_branch_unique" UNIQUE("id","branch_id"),
	CONSTRAINT "cashier_shifts_opening_nonnegative_chk" CHECK ("cashier_shifts"."opening_cash_balance" >= 0),
	CONSTRAINT "cashier_shifts_closing_nonnegative_chk" CHECK ("cashier_shifts"."closing_cash_balance" IS NULL OR "cashier_shifts"."closing_cash_balance" >= 0),
	CONSTRAINT "cashier_shifts_sales_nonnegative_chk" CHECK ("cashier_shifts"."cash_sales_total" >= 0),
	CONSTRAINT "cashier_shifts_refunds_nonnegative_chk" CHECK ("cashier_shifts"."cash_refunds_total" >= 0)
);
--> statement-breakpoint
CREATE TABLE "employee_activity_logs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"branch_id" uuid,
	"employee_user_id" uuid NOT NULL,
	"terminal_id" uuid,
	"action" varchar(120) NOT NULL,
	"entity_type" varchar(80) NOT NULL,
	"entity_id" uuid,
	"details" jsonb,
	"ip_address" varchar(64),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "pos_terminals" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"branch_id" uuid NOT NULL,
	"terminal_code" varchar(32) NOT NULL,
	"name" varchar(100) NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"last_heartbeat_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "pos_terminals_id_branch_unique" UNIQUE("id","branch_id")
);
--> statement-breakpoint
CREATE TABLE "payment_transactions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"payment_id" uuid NOT NULL,
	"transaction_reference" varchar(128) NOT NULL,
	"transaction_type" "payment_transaction_type" NOT NULL,
	"status" "payment_status" NOT NULL,
	"amount" numeric(12, 2) NOT NULL,
	"currency" varchar(3) DEFAULT 'USD' NOT NULL,
	"provider_response_reference" varchar(255),
	"metadata" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "payment_transactions_amount_positive_chk" CHECK ("payment_transactions"."amount" > 0)
);
--> statement-breakpoint
CREATE TABLE "payments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"booking_id" uuid NOT NULL,
	"provider" varchar(64) NOT NULL,
	"payment_method" "payment_method" NOT NULL,
	"status" "payment_status" DEFAULT 'PENDING' NOT NULL,
	"amount" numeric(12, 2) NOT NULL,
	"currency" varchar(3) DEFAULT 'USD' NOT NULL,
	"provider_reference" varchar(255),
	"idempotency_key" varchar(128) NOT NULL,
	"paid_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "payments_amount_positive_chk" CHECK ("payments"."amount" > 0)
);
--> statement-breakpoint
CREATE TABLE "refunds" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"payment_id" uuid NOT NULL,
	"booking_id" uuid NOT NULL,
	"processed_by_user_id" uuid,
	"amount" numeric(12, 2) NOT NULL,
	"currency" varchar(3) DEFAULT 'USD' NOT NULL,
	"reason" text NOT NULL,
	"status" "refund_status" DEFAULT 'PENDING' NOT NULL,
	"provider_reference" varchar(255),
	"processed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "refunds_amount_positive_chk" CHECK ("refunds"."amount" > 0)
);
--> statement-breakpoint
CREATE TABLE "permissions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" varchar(100) NOT NULL,
	"resource" varchar(64) NOT NULL,
	"action" varchar(64) NOT NULL,
	"description" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "role_permissions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"role_id" uuid NOT NULL,
	"permission_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "booking_discounts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"booking_id" uuid NOT NULL,
	"discount_id" uuid NOT NULL,
	"code_snapshot" varchar(64) NOT NULL,
	"discount_amount" numeric(12, 2) NOT NULL,
	"currency" varchar(3) DEFAULT 'USD' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "booking_discounts_amount_nonnegative_chk" CHECK ("booking_discounts"."discount_amount" >= 0)
);
--> statement-breakpoint
CREATE TABLE "discounts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" varchar(64) NOT NULL,
	"name" varchar(120) NOT NULL,
	"description" text,
	"branch_id" uuid,
	"discount_type" "discount_type" NOT NULL,
	"discount_value" numeric(12, 2) NOT NULL,
	"max_discount_amount" numeric(12, 2),
	"min_booking_amount" numeric(12, 2) DEFAULT '0.00' NOT NULL,
	"usage_limit" integer,
	"usage_count" integer DEFAULT 0 NOT NULL,
	"per_user_limit" integer,
	"valid_from" timestamp with time zone NOT NULL,
	"valid_until" timestamp with time zone NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "discounts_value_positive_chk" CHECK ("discounts"."discount_value" > 0),
	CONSTRAINT "discounts_min_amount_nonnegative_chk" CHECK ("discounts"."min_booking_amount" >= 0),
	CONSTRAINT "discounts_usage_count_nonnegative_chk" CHECK ("discounts"."usage_count" >= 0),
	CONSTRAINT "discounts_usage_limit_chk" CHECK ("discounts"."usage_limit" IS NULL OR "discounts"."usage_limit" > 0),
	CONSTRAINT "discounts_valid_window_chk" CHECK ("discounts"."valid_until" > "discounts"."valid_from")
);
--> statement-breakpoint
CREATE TABLE "ticket_pricing_rules" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" varchar(120) NOT NULL,
	"branch_id" uuid,
	"screen_type" "screen_type",
	"showtime_id" uuid,
	"seat_category_id" uuid NOT NULL,
	"base_price" numeric(12, 2) NOT NULL,
	"currency" varchar(3) DEFAULT 'USD' NOT NULL,
	"priority" integer DEFAULT 0 NOT NULL,
	"valid_from" timestamp with time zone,
	"valid_until" timestamp with time zone,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ticket_pricing_rules_price_nonnegative_chk" CHECK ("ticket_pricing_rules"."base_price" >= 0),
	CONSTRAINT "ticket_pricing_rules_window_chk" CHECK ("ticket_pricing_rules"."valid_until" IS NULL OR "ticket_pricing_rules"."valid_from" IS NULL OR "ticket_pricing_rules"."valid_until" > "ticket_pricing_rules"."valid_from")
);
--> statement-breakpoint
CREATE TABLE "roles" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" varchar(64) NOT NULL,
	"name" varchar(100) NOT NULL,
	"description" text,
	"is_system" boolean DEFAULT true NOT NULL,
	"is_branch_scoped" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "user_roles" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"role_id" uuid NOT NULL,
	"branch_id" uuid,
	"assigned_by" uuid,
	"assigned_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "screens" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"branch_id" uuid NOT NULL,
	"cinema_id" uuid NOT NULL,
	"name" varchar(100) NOT NULL,
	"screen_number" integer NOT NULL,
	"screen_type" "screen_type" DEFAULT 'STANDARD_2D' NOT NULL,
	"screen_width" numeric(8, 3) NOT NULL,
	"screen_height" numeric(8, 3) NOT NULL,
	"screen_position_config" jsonb NOT NULL,
	"default_turnaround_minutes" integer DEFAULT 20 NOT NULL,
	"status" "screen_status" DEFAULT 'ACTIVE' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "screens_id_branch_unique" UNIQUE("id","branch_id"),
	CONSTRAINT "screens_number_positive_chk" CHECK ("screens"."screen_number" > 0),
	CONSTRAINT "screens_width_positive_chk" CHECK ("screens"."screen_width" > 0),
	CONSTRAINT "screens_height_positive_chk" CHECK ("screens"."screen_height" > 0),
	CONSTRAINT "screens_turnaround_nonnegative_chk" CHECK ("screens"."default_turnaround_minutes" >= 0)
);
--> statement-breakpoint
CREATE TABLE "screen_layout_versions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"screen_id" uuid NOT NULL,
	"version_number" integer NOT NULL,
	"name" varchar(120) NOT NULL,
	"status" "layout_version_status" DEFAULT 'DRAFT' NOT NULL,
	"total_capacity" integer DEFAULT 0 NOT NULL,
	"coordinate_unit" varchar(24) DEFAULT 'NORMALIZED' NOT NULL,
	"stage_width" numeric(8, 3) DEFAULT '100.000' NOT NULL,
	"stage_depth" numeric(8, 3) DEFAULT '100.000' NOT NULL,
	"layout_config" jsonb NOT NULL,
	"created_by" uuid,
	"published_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "screen_layout_versions_id_screen_unique" UNIQUE("id","screen_id"),
	CONSTRAINT "screen_layout_versions_version_positive_chk" CHECK ("screen_layout_versions"."version_number" > 0),
	CONSTRAINT "screen_layout_versions_capacity_nonnegative_chk" CHECK ("screen_layout_versions"."total_capacity" >= 0),
	CONSTRAINT "screen_layout_versions_stage_width_positive_chk" CHECK ("screen_layout_versions"."stage_width" > 0),
	CONSTRAINT "screen_layout_versions_stage_depth_positive_chk" CHECK ("screen_layout_versions"."stage_depth" > 0)
);
--> statement-breakpoint
CREATE TABLE "seat_categories" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" "seat_category" NOT NULL,
	"name" varchar(80) NOT NULL,
	"description" text,
	"color_hex" varchar(16),
	"base_price_multiplier" numeric(5, 2) DEFAULT '1.00' NOT NULL,
	"is_accessible_default" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "seat_categories_multiplier_positive_chk" CHECK ("seat_categories"."base_price_multiplier" > 0)
);
--> statement-breakpoint
CREATE TABLE "seat_rows" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"layout_version_id" uuid NOT NULL,
	"section_id" uuid NOT NULL,
	"row_label" varchar(16) NOT NULL,
	"row_order" integer NOT NULL,
	"x_position" numeric(8, 4) NOT NULL,
	"y_position" numeric(8, 4) NOT NULL,
	"elevation_z" numeric(8, 4) DEFAULT '0.0000' NOT NULL,
	"seat_spacing" numeric(8, 4) DEFAULT '1.0000' NOT NULL,
	"row_curve" numeric(8, 4) DEFAULT '0.0000' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "seat_rows_id_layout_section_unique" UNIQUE("id","layout_version_id","section_id"),
	CONSTRAINT "seat_rows_order_nonnegative_chk" CHECK ("seat_rows"."row_order" >= 0),
	CONSTRAINT "seat_rows_spacing_positive_chk" CHECK ("seat_rows"."seat_spacing" > 0)
);
--> statement-breakpoint
CREATE TABLE "seating_sections" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"layout_version_id" uuid NOT NULL,
	"name" varchar(100) NOT NULL,
	"section_code" varchar(32) NOT NULL,
	"section_type" "section_type" NOT NULL,
	"display_order" integer NOT NULL,
	"x_position" numeric(8, 4) NOT NULL,
	"y_position" numeric(8, 4) NOT NULL,
	"width" numeric(8, 4) NOT NULL,
	"height" numeric(8, 4) NOT NULL,
	"aisle_configuration" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "seating_sections_id_layout_unique" UNIQUE("id","layout_version_id"),
	CONSTRAINT "seating_sections_display_order_nonnegative_chk" CHECK ("seating_sections"."display_order" >= 0),
	CONSTRAINT "seating_sections_width_positive_chk" CHECK ("seating_sections"."width" > 0),
	CONSTRAINT "seating_sections_height_positive_chk" CHECK ("seating_sections"."height" > 0)
);
--> statement-breakpoint
CREATE TABLE "seats" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"layout_version_id" uuid NOT NULL,
	"section_id" uuid NOT NULL,
	"row_id" uuid NOT NULL,
	"seat_number" integer NOT NULL,
	"seat_label" varchar(24) NOT NULL,
	"category_id" uuid NOT NULL,
	"x_position" numeric(8, 4) NOT NULL,
	"y_position" numeric(8, 4) NOT NULL,
	"z_position" numeric(8, 4) DEFAULT '0.0000' NOT NULL,
	"rotation" numeric(7, 3) DEFAULT '0.000' NOT NULL,
	"is_accessible" boolean DEFAULT false NOT NULL,
	"status" "seat_status" DEFAULT 'ACTIVE' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "seats_id_layout_unique" UNIQUE("id","layout_version_id"),
	CONSTRAINT "seats_number_positive_chk" CHECK ("seats"."seat_number" > 0),
	CONSTRAINT "seats_x_nonnegative_chk" CHECK ("seats"."x_position" >= 0),
	CONSTRAINT "seats_y_nonnegative_chk" CHECK ("seats"."y_position" >= 0),
	CONSTRAINT "seats_rotation_range_chk" CHECK ("seats"."rotation" >= -360 AND "seats"."rotation" <= 360)
);
--> statement-breakpoint
CREATE TABLE "system_settings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"key" varchar(120) NOT NULL,
	"value" jsonb NOT NULL,
	"value_type" varchar(32) DEFAULT 'json' NOT NULL,
	"description" text,
	"is_public" boolean DEFAULT false NOT NULL,
	"updated_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "showtimes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"movie_id" uuid NOT NULL,
	"branch_id" uuid NOT NULL,
	"screen_id" uuid NOT NULL,
	"layout_version_id" uuid NOT NULL,
	"start_time" timestamp with time zone NOT NULL,
	"end_time" timestamp with time zone NOT NULL,
	"turnaround_ends_at" timestamp with time zone NOT NULL,
	"language" varchar(64) NOT NULL,
	"subtitle_language" varchar(64),
	"status" "showtime_status" DEFAULT 'SCHEDULED' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "showtimes_id_layout_unique" UNIQUE("id","layout_version_id"),
	CONSTRAINT "showtimes_id_branch_unique" UNIQUE("id","branch_id"),
	CONSTRAINT "showtimes_end_after_start_chk" CHECK ("showtimes"."end_time" > "showtimes"."start_time"),
	CONSTRAINT "showtimes_turnaround_after_end_chk" CHECK ("showtimes"."turnaround_ends_at" >= "showtimes"."end_time")
);
--> statement-breakpoint
CREATE TABLE "ticket_checkins" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"ticket_id" uuid NOT NULL,
	"branch_id" uuid NOT NULL,
	"scanned_by" uuid NOT NULL,
	"scanned_at" timestamp with time zone DEFAULT now() NOT NULL,
	"device_reference" varchar(128),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "tickets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"ticket_number" varchar(40) NOT NULL,
	"booking_id" uuid NOT NULL,
	"booking_seat_id" uuid NOT NULL,
	"branch_id" uuid NOT NULL,
	"showtime_id" uuid NOT NULL,
	"seat_id" uuid NOT NULL,
	"qr_code_token_hash" varchar(128) NOT NULL,
	"status" "ticket_status" DEFAULT 'VALID' NOT NULL,
	"issued_at" timestamp with time zone DEFAULT now() NOT NULL,
	"used_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "tickets_id_branch_unique" UNIQUE("id","branch_id")
);
--> statement-breakpoint
CREATE TABLE "user_profiles" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"first_name" varchar(100) NOT NULL,
	"last_name" varchar(100) NOT NULL,
	"display_name" varchar(150),
	"avatar_url" text,
	"date_of_birth" date,
	"preferred_language" varchar(16) DEFAULT 'en' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"email" varchar(255),
	"phone" varchar(32),
	"status" "user_status" DEFAULT 'PENDING_VERIFICATION' NOT NULL,
	"email_verified_at" timestamp with time zone,
	"phone_verified_at" timestamp with time zone,
	"last_login_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_contact_required_chk" CHECK ("users"."email" IS NOT NULL OR "users"."phone" IS NOT NULL)
);
--> statement-breakpoint
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_actor_user_id_users_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_branch_id_branches_id_fk" FOREIGN KEY ("branch_id") REFERENCES "public"."branches"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "email_verification_tokens" ADD CONSTRAINT "email_verification_tokens_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "password_reset_tokens" ADD CONSTRAINT "password_reset_tokens_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "refresh_tokens" ADD CONSTRAINT "refresh_tokens_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_credentials" ADD CONSTRAINT "user_credentials_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "booking_seats" ADD CONSTRAINT "booking_seats_booking_id_bookings_id_fk" FOREIGN KEY ("booking_id") REFERENCES "public"."bookings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "booking_seats" ADD CONSTRAINT "booking_seats_showtime_id_showtimes_id_fk" FOREIGN KEY ("showtime_id") REFERENCES "public"."showtimes"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "booking_seats" ADD CONSTRAINT "booking_seats_showtime_seat_id_showtime_seats_id_fk" FOREIGN KEY ("showtime_seat_id") REFERENCES "public"."showtime_seats"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "booking_seats" ADD CONSTRAINT "booking_seats_seat_id_seats_id_fk" FOREIGN KEY ("seat_id") REFERENCES "public"."seats"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "booking_seats" ADD CONSTRAINT "booking_seats_booking_showtime_fk" FOREIGN KEY ("booking_id","showtime_id") REFERENCES "public"."bookings"("id","showtime_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "booking_seats" ADD CONSTRAINT "booking_seats_showtime_seat_fk" FOREIGN KEY ("showtime_seat_id","showtime_id","seat_id") REFERENCES "public"."showtime_seats"("id","showtime_id","seat_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "booking_status_history" ADD CONSTRAINT "booking_status_history_booking_id_bookings_id_fk" FOREIGN KEY ("booking_id") REFERENCES "public"."bookings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "booking_status_history" ADD CONSTRAINT "booking_status_history_changed_by_user_id_users_id_fk" FOREIGN KEY ("changed_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_customer_id_users_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_sold_by_employee_id_users_id_fk" FOREIGN KEY ("sold_by_employee_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_branch_id_branches_id_fk" FOREIGN KEY ("branch_id") REFERENCES "public"."branches"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_showtime_id_showtimes_id_fk" FOREIGN KEY ("showtime_id") REFERENCES "public"."showtimes"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_showtime_branch_fk" FOREIGN KEY ("showtime_id","branch_id") REFERENCES "public"."showtimes"("id","branch_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "branch_settings" ADD CONSTRAINT "branch_settings_branch_id_branches_id_fk" FOREIGN KEY ("branch_id") REFERENCES "public"."branches"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cinemas" ADD CONSTRAINT "cinemas_branch_id_branches_id_fk" FOREIGN KEY ("branch_id") REFERENCES "public"."branches"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "branch_employees" ADD CONSTRAINT "branch_employees_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "branch_employees" ADD CONSTRAINT "branch_employees_branch_id_branches_id_fk" FOREIGN KEY ("branch_id") REFERENCES "public"."branches"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seat_holds" ADD CONSTRAINT "seat_holds_showtime_id_showtimes_id_fk" FOREIGN KEY ("showtime_id") REFERENCES "public"."showtimes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seat_holds" ADD CONSTRAINT "seat_holds_seat_id_seats_id_fk" FOREIGN KEY ("seat_id") REFERENCES "public"."seats"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seat_holds" ADD CONSTRAINT "seat_holds_showtime_seat_id_showtime_seats_id_fk" FOREIGN KEY ("showtime_seat_id") REFERENCES "public"."showtime_seats"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seat_holds" ADD CONSTRAINT "seat_holds_customer_id_users_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seat_holds" ADD CONSTRAINT "seat_holds_held_by_employee_id_users_id_fk" FOREIGN KEY ("held_by_employee_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seat_holds" ADD CONSTRAINT "seat_holds_booking_id_bookings_id_fk" FOREIGN KEY ("booking_id") REFERENCES "public"."bookings"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seat_holds" ADD CONSTRAINT "seat_holds_showtime_seat_consistency_fk" FOREIGN KEY ("showtime_seat_id","showtime_id","seat_id") REFERENCES "public"."showtime_seats"("id","showtime_id","seat_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "showtime_seats" ADD CONSTRAINT "showtime_seats_showtime_id_showtimes_id_fk" FOREIGN KEY ("showtime_id") REFERENCES "public"."showtimes"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "showtime_seats" ADD CONSTRAINT "showtime_seats_seat_id_seats_id_fk" FOREIGN KEY ("seat_id") REFERENCES "public"."seats"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "showtime_seats" ADD CONSTRAINT "showtime_seats_booking_id_bookings_id_fk" FOREIGN KEY ("booking_id") REFERENCES "public"."bookings"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "showtime_seats" ADD CONSTRAINT "showtime_seats_showtime_layout_fk" FOREIGN KEY ("showtime_id","layout_version_id") REFERENCES "public"."showtimes"("id","layout_version_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "showtime_seats" ADD CONSTRAINT "showtime_seats_seat_layout_fk" FOREIGN KEY ("seat_id","layout_version_id") REFERENCES "public"."seats"("id","layout_version_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "showtime_seats" ADD CONSTRAINT "showtime_seats_booking_showtime_fk" FOREIGN KEY ("booking_id","showtime_id") REFERENCES "public"."bookings"("id","showtime_id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "movie_branches" ADD CONSTRAINT "movie_branches_movie_id_movies_id_fk" FOREIGN KEY ("movie_id") REFERENCES "public"."movies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "movie_branches" ADD CONSTRAINT "movie_branches_branch_id_branches_id_fk" FOREIGN KEY ("branch_id") REFERENCES "public"."branches"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "movie_cast" ADD CONSTRAINT "movie_cast_movie_id_movies_id_fk" FOREIGN KEY ("movie_id") REFERENCES "public"."movies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "movie_genres" ADD CONSTRAINT "movie_genres_movie_id_movies_id_fk" FOREIGN KEY ("movie_id") REFERENCES "public"."movies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "movie_genres" ADD CONSTRAINT "movie_genres_genre_id_genres_id_fk" FOREIGN KEY ("genre_id") REFERENCES "public"."genres"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "movie_media" ADD CONSTRAINT "movie_media_movie_id_movies_id_fk" FOREIGN KEY ("movie_id") REFERENCES "public"."movies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cash_reconciliations" ADD CONSTRAINT "cash_reconciliations_shift_id_cashier_shifts_id_fk" FOREIGN KEY ("shift_id") REFERENCES "public"."cashier_shifts"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cash_reconciliations" ADD CONSTRAINT "cash_reconciliations_branch_id_branches_id_fk" FOREIGN KEY ("branch_id") REFERENCES "public"."branches"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cash_reconciliations" ADD CONSTRAINT "cash_reconciliations_reconciled_by_users_id_fk" FOREIGN KEY ("reconciled_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cash_reconciliations" ADD CONSTRAINT "cash_reconciliations_shift_branch_fk" FOREIGN KEY ("shift_id","branch_id") REFERENCES "public"."cashier_shifts"("id","branch_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cashier_shifts" ADD CONSTRAINT "cashier_shifts_branch_id_branches_id_fk" FOREIGN KEY ("branch_id") REFERENCES "public"."branches"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cashier_shifts" ADD CONSTRAINT "cashier_shifts_terminal_id_pos_terminals_id_fk" FOREIGN KEY ("terminal_id") REFERENCES "public"."pos_terminals"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cashier_shifts" ADD CONSTRAINT "cashier_shifts_employee_id_users_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cashier_shifts" ADD CONSTRAINT "cashier_shifts_terminal_branch_fk" FOREIGN KEY ("terminal_id","branch_id") REFERENCES "public"."pos_terminals"("id","branch_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "employee_activity_logs" ADD CONSTRAINT "employee_activity_logs_branch_id_branches_id_fk" FOREIGN KEY ("branch_id") REFERENCES "public"."branches"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "employee_activity_logs" ADD CONSTRAINT "employee_activity_logs_employee_user_id_users_id_fk" FOREIGN KEY ("employee_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "employee_activity_logs" ADD CONSTRAINT "employee_activity_logs_terminal_id_pos_terminals_id_fk" FOREIGN KEY ("terminal_id") REFERENCES "public"."pos_terminals"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pos_terminals" ADD CONSTRAINT "pos_terminals_branch_id_branches_id_fk" FOREIGN KEY ("branch_id") REFERENCES "public"."branches"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment_transactions" ADD CONSTRAINT "payment_transactions_payment_id_payments_id_fk" FOREIGN KEY ("payment_id") REFERENCES "public"."payments"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_booking_id_bookings_id_fk" FOREIGN KEY ("booking_id") REFERENCES "public"."bookings"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "refunds" ADD CONSTRAINT "refunds_payment_id_payments_id_fk" FOREIGN KEY ("payment_id") REFERENCES "public"."payments"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "refunds" ADD CONSTRAINT "refunds_booking_id_bookings_id_fk" FOREIGN KEY ("booking_id") REFERENCES "public"."bookings"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "refunds" ADD CONSTRAINT "refunds_processed_by_user_id_users_id_fk" FOREIGN KEY ("processed_by_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "role_permissions" ADD CONSTRAINT "role_permissions_role_id_roles_id_fk" FOREIGN KEY ("role_id") REFERENCES "public"."roles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "role_permissions" ADD CONSTRAINT "role_permissions_permission_id_permissions_id_fk" FOREIGN KEY ("permission_id") REFERENCES "public"."permissions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "booking_discounts" ADD CONSTRAINT "booking_discounts_booking_id_bookings_id_fk" FOREIGN KEY ("booking_id") REFERENCES "public"."bookings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "booking_discounts" ADD CONSTRAINT "booking_discounts_discount_id_discounts_id_fk" FOREIGN KEY ("discount_id") REFERENCES "public"."discounts"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "discounts" ADD CONSTRAINT "discounts_branch_id_branches_id_fk" FOREIGN KEY ("branch_id") REFERENCES "public"."branches"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ticket_pricing_rules" ADD CONSTRAINT "ticket_pricing_rules_branch_id_branches_id_fk" FOREIGN KEY ("branch_id") REFERENCES "public"."branches"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ticket_pricing_rules" ADD CONSTRAINT "ticket_pricing_rules_showtime_id_showtimes_id_fk" FOREIGN KEY ("showtime_id") REFERENCES "public"."showtimes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ticket_pricing_rules" ADD CONSTRAINT "ticket_pricing_rules_seat_category_id_seat_categories_id_fk" FOREIGN KEY ("seat_category_id") REFERENCES "public"."seat_categories"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_roles" ADD CONSTRAINT "user_roles_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_roles" ADD CONSTRAINT "user_roles_role_id_roles_id_fk" FOREIGN KEY ("role_id") REFERENCES "public"."roles"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_roles" ADD CONSTRAINT "user_roles_branch_id_branches_id_fk" FOREIGN KEY ("branch_id") REFERENCES "public"."branches"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_roles" ADD CONSTRAINT "user_roles_assigned_by_users_id_fk" FOREIGN KEY ("assigned_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "screens" ADD CONSTRAINT "screens_branch_id_branches_id_fk" FOREIGN KEY ("branch_id") REFERENCES "public"."branches"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "screens" ADD CONSTRAINT "screens_cinema_id_cinemas_id_fk" FOREIGN KEY ("cinema_id") REFERENCES "public"."cinemas"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "screens" ADD CONSTRAINT "screens_cinema_branch_fk" FOREIGN KEY ("cinema_id","branch_id") REFERENCES "public"."cinemas"("id","branch_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "screen_layout_versions" ADD CONSTRAINT "screen_layout_versions_screen_id_screens_id_fk" FOREIGN KEY ("screen_id") REFERENCES "public"."screens"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "screen_layout_versions" ADD CONSTRAINT "screen_layout_versions_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seat_rows" ADD CONSTRAINT "seat_rows_layout_version_id_screen_layout_versions_id_fk" FOREIGN KEY ("layout_version_id") REFERENCES "public"."screen_layout_versions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seat_rows" ADD CONSTRAINT "seat_rows_section_id_seating_sections_id_fk" FOREIGN KEY ("section_id") REFERENCES "public"."seating_sections"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seat_rows" ADD CONSTRAINT "seat_rows_section_layout_fk" FOREIGN KEY ("section_id","layout_version_id") REFERENCES "public"."seating_sections"("id","layout_version_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seating_sections" ADD CONSTRAINT "seating_sections_layout_version_id_screen_layout_versions_id_fk" FOREIGN KEY ("layout_version_id") REFERENCES "public"."screen_layout_versions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seats" ADD CONSTRAINT "seats_layout_version_id_screen_layout_versions_id_fk" FOREIGN KEY ("layout_version_id") REFERENCES "public"."screen_layout_versions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seats" ADD CONSTRAINT "seats_section_id_seating_sections_id_fk" FOREIGN KEY ("section_id") REFERENCES "public"."seating_sections"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seats" ADD CONSTRAINT "seats_row_id_seat_rows_id_fk" FOREIGN KEY ("row_id") REFERENCES "public"."seat_rows"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seats" ADD CONSTRAINT "seats_category_id_seat_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."seat_categories"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seats" ADD CONSTRAINT "seats_row_layout_section_fk" FOREIGN KEY ("row_id","layout_version_id","section_id") REFERENCES "public"."seat_rows"("id","layout_version_id","section_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "system_settings" ADD CONSTRAINT "system_settings_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "showtimes" ADD CONSTRAINT "showtimes_movie_id_movies_id_fk" FOREIGN KEY ("movie_id") REFERENCES "public"."movies"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "showtimes" ADD CONSTRAINT "showtimes_branch_id_branches_id_fk" FOREIGN KEY ("branch_id") REFERENCES "public"."branches"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "showtimes" ADD CONSTRAINT "showtimes_screen_id_screens_id_fk" FOREIGN KEY ("screen_id") REFERENCES "public"."screens"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "showtimes" ADD CONSTRAINT "showtimes_layout_version_id_screen_layout_versions_id_fk" FOREIGN KEY ("layout_version_id") REFERENCES "public"."screen_layout_versions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "showtimes" ADD CONSTRAINT "showtimes_screen_branch_fk" FOREIGN KEY ("screen_id","branch_id") REFERENCES "public"."screens"("id","branch_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "showtimes" ADD CONSTRAINT "showtimes_layout_screen_fk" FOREIGN KEY ("layout_version_id","screen_id") REFERENCES "public"."screen_layout_versions"("id","screen_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ticket_checkins" ADD CONSTRAINT "ticket_checkins_ticket_id_tickets_id_fk" FOREIGN KEY ("ticket_id") REFERENCES "public"."tickets"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ticket_checkins" ADD CONSTRAINT "ticket_checkins_branch_id_branches_id_fk" FOREIGN KEY ("branch_id") REFERENCES "public"."branches"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ticket_checkins" ADD CONSTRAINT "ticket_checkins_scanned_by_users_id_fk" FOREIGN KEY ("scanned_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ticket_checkins" ADD CONSTRAINT "ticket_checkins_ticket_branch_fk" FOREIGN KEY ("ticket_id","branch_id") REFERENCES "public"."tickets"("id","branch_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tickets" ADD CONSTRAINT "tickets_booking_id_bookings_id_fk" FOREIGN KEY ("booking_id") REFERENCES "public"."bookings"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tickets" ADD CONSTRAINT "tickets_booking_seat_id_booking_seats_id_fk" FOREIGN KEY ("booking_seat_id") REFERENCES "public"."booking_seats"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tickets" ADD CONSTRAINT "tickets_branch_id_branches_id_fk" FOREIGN KEY ("branch_id") REFERENCES "public"."branches"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tickets" ADD CONSTRAINT "tickets_showtime_id_showtimes_id_fk" FOREIGN KEY ("showtime_id") REFERENCES "public"."showtimes"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tickets" ADD CONSTRAINT "tickets_seat_id_seats_id_fk" FOREIGN KEY ("seat_id") REFERENCES "public"."seats"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tickets" ADD CONSTRAINT "tickets_booking_branch_fk" FOREIGN KEY ("booking_id","branch_id") REFERENCES "public"."bookings"("id","branch_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tickets" ADD CONSTRAINT "tickets_booking_showtime_fk" FOREIGN KEY ("booking_id","showtime_id") REFERENCES "public"."bookings"("id","showtime_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_profiles" ADD CONSTRAINT "user_profiles_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "audit_logs_actor_created_idx" ON "audit_logs" USING btree ("actor_user_id","created_at");--> statement-breakpoint
CREATE INDEX "audit_logs_branch_created_idx" ON "audit_logs" USING btree ("branch_id","created_at");--> statement-breakpoint
CREATE INDEX "audit_logs_resource_idx" ON "audit_logs" USING btree ("resource_type","resource_id");--> statement-breakpoint
CREATE UNIQUE INDEX "email_verification_tokens_hash_unique_idx" ON "email_verification_tokens" USING btree ("token_hash");--> statement-breakpoint
CREATE INDEX "email_verification_tokens_user_id_idx" ON "email_verification_tokens" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "email_verification_tokens_expires_at_idx" ON "email_verification_tokens" USING btree ("expires_at");--> statement-breakpoint
CREATE UNIQUE INDEX "password_reset_tokens_hash_unique_idx" ON "password_reset_tokens" USING btree ("token_hash");--> statement-breakpoint
CREATE INDEX "password_reset_tokens_user_id_idx" ON "password_reset_tokens" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "password_reset_tokens_expires_at_idx" ON "password_reset_tokens" USING btree ("expires_at");--> statement-breakpoint
CREATE UNIQUE INDEX "refresh_tokens_token_hash_unique_idx" ON "refresh_tokens" USING btree ("token_hash");--> statement-breakpoint
CREATE INDEX "refresh_tokens_user_id_idx" ON "refresh_tokens" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "refresh_tokens_family_id_idx" ON "refresh_tokens" USING btree ("token_family_id");--> statement-breakpoint
CREATE INDEX "refresh_tokens_expires_at_idx" ON "refresh_tokens" USING btree ("expires_at");--> statement-breakpoint
CREATE UNIQUE INDEX "user_credentials_user_id_unique_idx" ON "user_credentials" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "booking_seats_booking_seat_unique_idx" ON "booking_seats" USING btree ("booking_id","seat_id");--> statement-breakpoint
CREATE INDEX "booking_seats_showtime_seat_idx" ON "booking_seats" USING btree ("showtime_id","seat_id");--> statement-breakpoint
CREATE INDEX "booking_status_history_booking_created_idx" ON "booking_status_history" USING btree ("booking_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "bookings_reference_unique_idx" ON "bookings" USING btree ("booking_reference");--> statement-breakpoint
CREATE INDEX "bookings_customer_created_idx" ON "bookings" USING btree ("customer_id","created_at");--> statement-breakpoint
CREATE INDEX "bookings_branch_status_idx" ON "bookings" USING btree ("branch_id","status");--> statement-breakpoint
CREATE INDEX "bookings_showtime_status_idx" ON "bookings" USING btree ("showtime_id","status");--> statement-breakpoint
CREATE INDEX "bookings_channel_status_idx" ON "bookings" USING btree ("channel","status");--> statement-breakpoint
CREATE UNIQUE INDEX "branch_settings_branch_id_unique_idx" ON "branch_settings" USING btree ("branch_id");--> statement-breakpoint
CREATE UNIQUE INDEX "branches_code_unique_idx" ON "branches" USING btree ("code");--> statement-breakpoint
CREATE UNIQUE INDEX "branches_slug_unique_idx" ON "branches" USING btree ("slug");--> statement-breakpoint
CREATE INDEX "branches_status_idx" ON "branches" USING btree ("status");--> statement-breakpoint
CREATE INDEX "branches_city_country_idx" ON "branches" USING btree ("city","country");--> statement-breakpoint
CREATE UNIQUE INDEX "cinemas_branch_code_unique_idx" ON "cinemas" USING btree ("branch_id","code");--> statement-breakpoint
CREATE UNIQUE INDEX "cinemas_branch_name_unique_idx" ON "cinemas" USING btree ("branch_id","name");--> statement-breakpoint
CREATE INDEX "cinemas_branch_status_idx" ON "cinemas" USING btree ("branch_id","status");--> statement-breakpoint
CREATE UNIQUE INDEX "branch_employees_user_branch_unique_idx" ON "branch_employees" USING btree ("user_id","branch_id");--> statement-breakpoint
CREATE UNIQUE INDEX "branch_employees_branch_code_unique_idx" ON "branch_employees" USING btree ("branch_id","employee_code");--> statement-breakpoint
CREATE INDEX "branch_employees_branch_status_idx" ON "branch_employees" USING btree ("branch_id","employee_status");--> statement-breakpoint
CREATE UNIQUE INDEX "seat_holds_active_showtime_seat_unique_idx" ON "seat_holds" USING btree ("showtime_id","seat_id") WHERE "seat_holds"."released_at" IS NULL;--> statement-breakpoint
CREATE INDEX "seat_holds_showtime_idx" ON "seat_holds" USING btree ("showtime_id");--> statement-breakpoint
CREATE INDEX "seat_holds_seat_idx" ON "seat_holds" USING btree ("seat_id");--> statement-breakpoint
CREATE INDEX "seat_holds_expires_at_idx" ON "seat_holds" USING btree ("expires_at");--> statement-breakpoint
CREATE INDEX "seat_holds_customer_idx" ON "seat_holds" USING btree ("customer_id");--> statement-breakpoint
CREATE UNIQUE INDEX "showtime_seats_showtime_seat_unique_idx" ON "showtime_seats" USING btree ("showtime_id","seat_id");--> statement-breakpoint
CREATE INDEX "showtime_seats_showtime_status_idx" ON "showtime_seats" USING btree ("showtime_id","status");--> statement-breakpoint
CREATE INDEX "showtime_seats_booking_id_idx" ON "showtime_seats" USING btree ("booking_id");--> statement-breakpoint
CREATE UNIQUE INDEX "genres_name_unique_idx" ON "genres" USING btree ("name");--> statement-breakpoint
CREATE UNIQUE INDEX "genres_slug_unique_idx" ON "genres" USING btree ("slug");--> statement-breakpoint
CREATE UNIQUE INDEX "movie_branches_movie_branch_unique_idx" ON "movie_branches" USING btree ("movie_id","branch_id");--> statement-breakpoint
CREATE INDEX "movie_branches_branch_available_idx" ON "movie_branches" USING btree ("branch_id","is_available");--> statement-breakpoint
CREATE INDEX "movie_cast_movie_order_idx" ON "movie_cast" USING btree ("movie_id","billing_order");--> statement-breakpoint
CREATE UNIQUE INDEX "movie_genres_movie_genre_unique_idx" ON "movie_genres" USING btree ("movie_id","genre_id");--> statement-breakpoint
CREATE INDEX "movie_genres_genre_id_idx" ON "movie_genres" USING btree ("genre_id");--> statement-breakpoint
CREATE INDEX "movie_media_movie_type_idx" ON "movie_media" USING btree ("movie_id","media_type");--> statement-breakpoint
CREATE UNIQUE INDEX "movies_slug_unique_idx" ON "movies" USING btree ("slug");--> statement-breakpoint
CREATE INDEX "movies_status_release_idx" ON "movies" USING btree ("status","release_date");--> statement-breakpoint
CREATE INDEX "notifications_user_read_created_idx" ON "notifications" USING btree ("user_id","is_read","created_at");--> statement-breakpoint
CREATE INDEX "notifications_type_idx" ON "notifications" USING btree ("type");--> statement-breakpoint
CREATE UNIQUE INDEX "cash_reconciliations_shift_unique_idx" ON "cash_reconciliations" USING btree ("shift_id");--> statement-breakpoint
CREATE INDEX "cash_reconciliations_branch_reconciled_idx" ON "cash_reconciliations" USING btree ("branch_id","reconciled_at");--> statement-breakpoint
CREATE INDEX "cashier_shifts_branch_status_idx" ON "cashier_shifts" USING btree ("branch_id","status");--> statement-breakpoint
CREATE INDEX "cashier_shifts_employee_opened_idx" ON "cashier_shifts" USING btree ("employee_id","opened_at");--> statement-breakpoint
CREATE INDEX "employee_activity_logs_branch_created_idx" ON "employee_activity_logs" USING btree ("branch_id","created_at");--> statement-breakpoint
CREATE INDEX "employee_activity_logs_employee_created_idx" ON "employee_activity_logs" USING btree ("employee_user_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "pos_terminals_branch_code_unique_idx" ON "pos_terminals" USING btree ("branch_id","terminal_code");--> statement-breakpoint
CREATE UNIQUE INDEX "payment_transactions_reference_unique_idx" ON "payment_transactions" USING btree ("transaction_reference");--> statement-breakpoint
CREATE INDEX "payment_transactions_payment_idx" ON "payment_transactions" USING btree ("payment_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "payments_idempotency_key_unique_idx" ON "payments" USING btree ("idempotency_key");--> statement-breakpoint
CREATE INDEX "payments_booking_status_idx" ON "payments" USING btree ("booking_id","status");--> statement-breakpoint
CREATE INDEX "payments_provider_reference_idx" ON "payments" USING btree ("provider_reference");--> statement-breakpoint
CREATE INDEX "refunds_payment_status_idx" ON "refunds" USING btree ("payment_id","status");--> statement-breakpoint
CREATE INDEX "refunds_booking_status_idx" ON "refunds" USING btree ("booking_id","status");--> statement-breakpoint
CREATE INDEX "refunds_provider_reference_idx" ON "refunds" USING btree ("provider_reference");--> statement-breakpoint
CREATE UNIQUE INDEX "permissions_code_unique_idx" ON "permissions" USING btree ("code");--> statement-breakpoint
CREATE INDEX "permissions_resource_action_idx" ON "permissions" USING btree ("resource","action");--> statement-breakpoint
CREATE UNIQUE INDEX "role_permissions_role_perm_unique_idx" ON "role_permissions" USING btree ("role_id","permission_id");--> statement-breakpoint
CREATE INDEX "role_permissions_permission_id_idx" ON "role_permissions" USING btree ("permission_id");--> statement-breakpoint
CREATE UNIQUE INDEX "booking_discounts_booking_discount_unique_idx" ON "booking_discounts" USING btree ("booking_id","discount_id");--> statement-breakpoint
CREATE UNIQUE INDEX "discounts_code_unique_idx" ON "discounts" USING btree (upper("code"));--> statement-breakpoint
CREATE INDEX "discounts_branch_active_idx" ON "discounts" USING btree ("branch_id","is_active");--> statement-breakpoint
CREATE INDEX "ticket_pricing_rules_lookup_idx" ON "ticket_pricing_rules" USING btree ("branch_id","showtime_id","seat_category_id","is_active");--> statement-breakpoint
CREATE UNIQUE INDEX "roles_code_unique_idx" ON "roles" USING btree ("code");--> statement-breakpoint
CREATE UNIQUE INDEX "user_roles_global_unique_idx" ON "user_roles" USING btree ("user_id","role_id") WHERE "user_roles"."branch_id" IS NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "user_roles_branch_unique_idx" ON "user_roles" USING btree ("user_id","role_id","branch_id") WHERE "user_roles"."branch_id" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "user_roles_user_id_idx" ON "user_roles" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "user_roles_branch_id_idx" ON "user_roles" USING btree ("branch_id");--> statement-breakpoint
CREATE UNIQUE INDEX "screens_cinema_number_unique_idx" ON "screens" USING btree ("cinema_id","screen_number");--> statement-breakpoint
CREATE INDEX "screens_branch_status_idx" ON "screens" USING btree ("branch_id","status");--> statement-breakpoint
CREATE UNIQUE INDEX "screen_layout_versions_screen_version_unique_idx" ON "screen_layout_versions" USING btree ("screen_id","version_number");--> statement-breakpoint
CREATE INDEX "screen_layout_versions_screen_status_idx" ON "screen_layout_versions" USING btree ("screen_id","status");--> statement-breakpoint
CREATE UNIQUE INDEX "seat_categories_code_unique_idx" ON "seat_categories" USING btree ("code");--> statement-breakpoint
CREATE UNIQUE INDEX "seat_rows_section_label_unique_idx" ON "seat_rows" USING btree ("section_id","row_label");--> statement-breakpoint
CREATE UNIQUE INDEX "seat_rows_section_order_unique_idx" ON "seat_rows" USING btree ("section_id","row_order");--> statement-breakpoint
CREATE UNIQUE INDEX "seating_sections_layout_code_unique_idx" ON "seating_sections" USING btree ("layout_version_id","section_code");--> statement-breakpoint
CREATE UNIQUE INDEX "seating_sections_layout_order_unique_idx" ON "seating_sections" USING btree ("layout_version_id","display_order");--> statement-breakpoint
CREATE UNIQUE INDEX "seats_layout_label_unique_idx" ON "seats" USING btree ("layout_version_id","seat_label");--> statement-breakpoint
CREATE UNIQUE INDEX "seats_row_number_unique_idx" ON "seats" USING btree ("row_id","seat_number");--> statement-breakpoint
CREATE INDEX "seats_layout_category_idx" ON "seats" USING btree ("layout_version_id","category_id");--> statement-breakpoint
CREATE UNIQUE INDEX "system_settings_key_unique_idx" ON "system_settings" USING btree ("key");--> statement-breakpoint
CREATE INDEX "showtimes_branch_start_idx" ON "showtimes" USING btree ("branch_id","start_time");--> statement-breakpoint
CREATE INDEX "showtimes_movie_start_idx" ON "showtimes" USING btree ("movie_id","start_time");--> statement-breakpoint
CREATE INDEX "showtimes_screen_start_idx" ON "showtimes" USING btree ("screen_id","start_time");--> statement-breakpoint
CREATE INDEX "showtimes_status_start_idx" ON "showtimes" USING btree ("status","start_time");--> statement-breakpoint
CREATE UNIQUE INDEX "ticket_checkins_ticket_unique_idx" ON "ticket_checkins" USING btree ("ticket_id");--> statement-breakpoint
CREATE INDEX "ticket_checkins_branch_scanned_idx" ON "ticket_checkins" USING btree ("branch_id","scanned_at");--> statement-breakpoint
CREATE UNIQUE INDEX "tickets_ticket_number_unique_idx" ON "tickets" USING btree ("ticket_number");--> statement-breakpoint
CREATE UNIQUE INDEX "tickets_booking_seat_unique_idx" ON "tickets" USING btree ("booking_seat_id");--> statement-breakpoint
CREATE UNIQUE INDEX "tickets_qr_hash_unique_idx" ON "tickets" USING btree ("qr_code_token_hash");--> statement-breakpoint
CREATE INDEX "tickets_showtime_status_idx" ON "tickets" USING btree ("showtime_id","status");--> statement-breakpoint
CREATE INDEX "tickets_branch_status_idx" ON "tickets" USING btree ("branch_id","status");--> statement-breakpoint
CREATE UNIQUE INDEX "user_profiles_user_id_unique_idx" ON "user_profiles" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "users_email_unique_idx" ON "users" USING btree (lower("email")) WHERE "users"."email" IS NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "users_phone_unique_idx" ON "users" USING btree ("phone") WHERE "users"."phone" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "users_status_idx" ON "users" USING btree ("status");