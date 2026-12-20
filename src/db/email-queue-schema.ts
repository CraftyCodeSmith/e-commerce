import { integer, jsonb, pgTable, text, timestamp, uuid, index } from "drizzle-orm/pg-core";

export const emailDeliveries = pgTable(
  "email_deliveries",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    jobId: text("job_id").notNull().unique(),
    template: text("template").notNull(),
    recipientHash: text("recipient_hash").notNull(),
    recipientMasked: text("recipient_masked").notNull(),
    status: text("status").notNull(),
    attemptsMade: integer("attempts_made").notNull().default(0),
    maxAttempts: integer("max_attempts").notNull().default(3),
    lastError: text("last_error"),
    providerMessageId: text("provider_message_id"),
    queuedAt: timestamp("queued_at").defaultNow().notNull(),
    sentAt: timestamp("sent_at"),
    deadLetteredAt: timestamp("dead_lettered_at"),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (table) => [
    index("idx_email_deliveries_job_id").on(table.jobId),
    index("idx_email_deliveries_status").on(table.status),
  ],
);

export const emailDlqEntries = pgTable(
  "email_dlq_entries",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    deliveryId: text("delivery_id").references(() => emailDeliveries.jobId, {
      onDelete: "set null",
    }),
    originalJobId: text("original_job_id").notNull(),
    dlqJobId: text("dlq_job_id").notNull().unique(),
    template: text("template").notNull(),
    recipientHash: text("recipient_hash").notNull(),
    payloadSummary: jsonb("payload_summary").notNull(),
    errorMessage: text("error_message").notNull(),
    errorStack: text("error_stack"),
    attemptsMade: integer("attempts_made").notNull().default(0),
    status: text("status").notNull().default("open"),
    replayedAt: timestamp("replayed_at"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    index("idx_email_dlq_entries_delivery").on(table.deliveryId),
    index("idx_email_dlq_entries_status").on(table.status),
  ],
);
