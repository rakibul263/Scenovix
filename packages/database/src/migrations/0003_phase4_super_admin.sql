CREATE TABLE "employee_invitation_tokens" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"branch_id" uuid,
	"email" varchar(255) NOT NULL,
	"token_hash" varchar(128) NOT NULL,
	"invited_by" uuid,
	"expires_at" timestamp with time zone NOT NULL,
	"consumed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "branches" ADD COLUMN "logo_url" text;--> statement-breakpoint
ALTER TABLE "branches" ADD COLUMN "area" varchar(100);--> statement-breakpoint
ALTER TABLE "branches" ADD COLUMN "state_division" varchar(100);--> statement-breakpoint
ALTER TABLE "branches" ADD COLUMN "alternative_phone" varchar(32);--> statement-breakpoint
ALTER TABLE "branches" ADD COLUMN "website" varchar(255);--> statement-breakpoint
ALTER TABLE "branches" ADD COLUMN "operating_days" text[] DEFAULT ARRAY['MON','TUE','WED','THU','FRI','SAT','SUN']::text[] NOT NULL;--> statement-breakpoint
ALTER TABLE "branches" ADD COLUMN "manager_user_id" uuid;--> statement-breakpoint
ALTER TABLE "branches" ADD COLUMN "archived_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "employee_invitation_tokens" ADD CONSTRAINT "employee_invitation_tokens_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "employee_invitation_tokens" ADD CONSTRAINT "employee_invitation_tokens_branch_id_branches_id_fk" FOREIGN KEY ("branch_id") REFERENCES "public"."branches"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "employee_invitation_tokens" ADD CONSTRAINT "employee_invitation_tokens_invited_by_users_id_fk" FOREIGN KEY ("invited_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "employee_invitation_tokens_hash_unique_idx" ON "employee_invitation_tokens" USING btree ("token_hash");--> statement-breakpoint
CREATE INDEX "employee_invitation_tokens_user_id_idx" ON "employee_invitation_tokens" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "employee_invitation_tokens_expires_at_idx" ON "employee_invitation_tokens" USING btree ("expires_at");--> statement-breakpoint
ALTER TABLE "branches" ADD CONSTRAINT "branches_manager_user_id_users_id_fk" FOREIGN KEY ("manager_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;