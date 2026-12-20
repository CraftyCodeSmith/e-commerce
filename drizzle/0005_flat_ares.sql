CREATE TABLE "email_deliveries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"job_id" text NOT NULL,
	"template" text NOT NULL,
	"recipient_hash" text NOT NULL,
	"recipient_masked" text NOT NULL,
	"status" text NOT NULL,
	"attempts_made" integer DEFAULT 0 NOT NULL,
	"max_attempts" integer DEFAULT 3 NOT NULL,
	"last_error" text,
	"provider_message_id" text,
	"queued_at" timestamp DEFAULT now() NOT NULL,
	"sent_at" timestamp,
	"dead_lettered_at" timestamp,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "email_deliveries_job_id_unique" UNIQUE("job_id")
);
--> statement-breakpoint
CREATE TABLE "email_dlq_entries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"delivery_id" text,
	"original_job_id" text NOT NULL,
	"dlq_job_id" text NOT NULL,
	"template" text NOT NULL,
	"recipient_hash" text NOT NULL,
	"payload_summary" jsonb NOT NULL,
	"error_message" text NOT NULL,
	"error_stack" text,
	"attempts_made" integer DEFAULT 0 NOT NULL,
	"status" text DEFAULT 'open' NOT NULL,
	"replayed_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "email_dlq_entries_dlq_job_id_unique" UNIQUE("dlq_job_id")
);
--> statement-breakpoint
ALTER TABLE "email_dlq_entries" ADD CONSTRAINT "email_dlq_entries_delivery_id_email_deliveries_job_id_fk" FOREIGN KEY ("delivery_id") REFERENCES "public"."email_deliveries"("job_id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_email_deliveries_job_id" ON "email_deliveries" USING btree ("job_id");--> statement-breakpoint
CREATE INDEX "idx_email_deliveries_status" ON "email_deliveries" USING btree ("status");--> statement-breakpoint
CREATE INDEX "idx_email_dlq_entries_delivery" ON "email_dlq_entries" USING btree ("delivery_id");--> statement-breakpoint
CREATE INDEX "idx_email_dlq_entries_status" ON "email_dlq_entries" USING btree ("status");