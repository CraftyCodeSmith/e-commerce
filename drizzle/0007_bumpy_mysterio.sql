ALTER TABLE "idempotency_keys" ADD COLUMN "status_code" integer;--> statement-breakpoint
ALTER TABLE "idempotency_keys" ADD COLUMN "response_body" jsonb;--> statement-breakpoint
ALTER TABLE "idempotency_keys" ADD COLUMN "status" varchar(16) DEFAULT 'PENDING' NOT NULL;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "snapshot" jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "idempotency_keys" ADD CONSTRAINT "idempotency_status_check" CHECK ("idempotency_keys"."status" in ('PENDING','COMPLETE'));