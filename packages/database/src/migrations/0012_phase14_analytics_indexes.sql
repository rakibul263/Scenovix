CREATE INDEX "bookings_branch_created_idx" ON "bookings" USING btree ("branch_id","created_at");--> statement-breakpoint
CREATE INDEX "bookings_status_created_idx" ON "bookings" USING btree ("status","created_at");--> statement-breakpoint
CREATE INDEX "cashier_shifts_branch_opened_idx" ON "cashier_shifts" USING btree ("branch_id","opened_at");--> statement-breakpoint
CREATE INDEX "payments_status_created_idx" ON "payments" USING btree ("status","created_at");--> statement-breakpoint
CREATE INDEX "refunds_status_created_idx" ON "refunds" USING btree ("status","created_at");