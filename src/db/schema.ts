import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uuid,
  varchar,
  bigint,
} from "drizzle-orm/pg-core";

/**
 * Application domain schema.
 *
 * NOTE: Authentication/session/account/verification tables are managed by
 * Better Auth (owned by the Better Auth integration, not this schema).
 * `orders.user_id` references the Better Auth user id.
 */

export const products = pgTable(
  "products",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    skuId: text("sku_id").notNull().unique(),
    title: text("title").notNull(),
    description: text("description").notNull(),
    category: text("category").notNull(),
    currency: varchar("currency", { length: 3 }).notNull().default("INR"),
    priceMinor: bigint("price_minor", { mode: "number" }).notNull(),
    taxBps: integer("tax_bps").notNull(),
    remainingQty: integer("remaining_qty").notNull(),
    isActive: boolean("is_active").notNull().default(true),
    imageS3Key: text("image_s3_key"),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [index("idx_products_active_cat").on(t.isActive, t.category)],
);

export const idempotencyKeys = pgTable(
  "idempotency_keys",
  {
    scope: text("scope").notNull(),
    key: text("key").notNull(),
    requestHash: text("request_hash").notNull(),
    responseSnapshot: jsonb("response_snapshot"),
    statusCode: integer("status_code"),
    responseBody: jsonb("response_body"),
    status: varchar("status", { length: 16 }).notNull().default("PENDING"),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.scope, t.key] }),
    index("idx_idempotency_expires").on(t.expiresAt),
    check(
      "idempotency_status_check",
      sql`${t.status} in ('PENDING','COMPLETE')`,
    ),
  ],
);

export const orders = pgTable(
  "orders",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id").notNull(),
    status: varchar("status", { length: 32 }).notNull(),
    currency: varchar("currency", { length: 3 }).notNull(),
    subtotalMinor: bigint("subtotal_minor", { mode: "number" }).notNull(),
    taxMinor: bigint("tax_minor", { mode: "number" }).notNull(),
    totalMinor: bigint("total_minor", { mode: "number" }).notNull(),
    snapshot: jsonb("snapshot").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index("idx_orders_user_status").on(t.userId, t.status, t.createdAt),
    check(
      "orders_status_check",
      sql`${t.status} in ('PENDING_PAYMENT','PAID','CANCELLED','REFUNDED')`,
    ),
    check("orders_subtotal_check", sql`${t.subtotalMinor} >= 0`),
    check("orders_tax_check", sql`${t.taxMinor} >= 0`),
    check("orders_total_check", sql`${t.totalMinor} >= 0`),
  ],
);

export const orderItems = pgTable(
  "order_items",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    orderId: uuid("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    productId: uuid("product_id")
      .notNull()
      .references(() => products.id),
    skuId: text("sku_id").notNull(),
    qty: integer("qty").notNull(),
    unitPriceMinor: bigint("unit_price_minor", { mode: "number" }).notNull(),
    taxBps: integer("tax_bps").notNull(),
    taxMinor: bigint("tax_minor", { mode: "number" }).notNull(),
  },
  (t) => [
    check("order_items_qty_check", sql`${t.qty} > 0`),
    check("order_items_unit_price_check", sql`${t.unitPriceMinor} >= 0`),
    check("order_items_tax_bps_check", sql`${t.taxBps} >= 0`),
    check("order_items_tax_check", sql`${t.taxMinor} >= 0`),
  ],
);

export const inventoryReservations = pgTable(
  "inventory_reservations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    orderId: uuid("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    productId: uuid("product_id")
      .notNull()
      .references(() => products.id),
    qty: integer("qty").notNull(),
    status: varchar("status", { length: 16 }).notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index("idx_reservations_expiry").on(t.status, t.expiresAt),
    check(
      "reservations_status_check",
      sql`${t.status} in ('HELD','CONFIRMED','EXPIRED','RELEASED')`,
    ),
    check("reservations_qty_check", sql`${t.qty} > 0`),
  ],
);

export const payments = pgTable(
  "payments",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    orderId: uuid("order_id")
      .notNull()
      .references(() => orders.id),
    provider: text("provider").notNull(),
    providerIntentId: text("provider_intent_id").unique(),
    status: varchar("status", { length: 32 }).notNull(),
    amountMinor: bigint("amount_minor", { mode: "number" }).notNull(),
    refundedMinor: bigint("refunded_minor", { mode: "number" }).notNull().default(0),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    check(
      "payments_status_check",
      sql`${t.status} in ('INITIATED','CAPTURED','FAILED','REFUNDED')`,
    ),
    check("payments_refunded_check", sql`${t.refundedMinor} <= ${t.amountMinor}`),
    check("payments_refunded_nonneg", sql`${t.refundedMinor} >= 0`),
  ],
);

export const webhookEvents = pgTable(
  "webhook_events",
  {
    provider: text("provider").notNull(),
    eventId: text("event_id").notNull(),
    payloadHash: text("payload_hash").notNull(),
    processedAt: timestamp("processed_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.provider, t.eventId] })],
);

export const ledgerEntries = pgTable(
  "ledger_entries",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    accountCode: text("account_code").notNull(),
    direction: varchar("direction", { length: 16 }).notNull(),
    amountMinor: bigint("amount_minor", { mode: "number" }).notNull(),
    currency: varchar("currency", { length: 3 }).notNull(),
    referenceType: text("reference_type").notNull(),
    referenceId: uuid("reference_id").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index("idx_ledger_ref").on(t.referenceType, t.referenceId),
    check("ledger_direction_check", sql`${t.direction} in ('DEBIT','CREDIT')`),
    check("ledger_amount_check", sql`${t.amountMinor} > 0`),
  ],
);

export const invoices = pgTable(
  "invoices",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    invoiceNumber: text("invoice_number").notNull().unique(),
    orderId: uuid("order_id")
      .notNull()
      .unique()
      .references(() => orders.id),
    status: varchar("status", { length: 16 }).notNull(),
    totalsJson: jsonb("totals_json").notNull(),
    pdfS3Key: text("pdf_s3_key").notNull(),
    issuedAt: timestamp("issued_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    check(
      "invoices_status_check",
      sql`${t.status} in ('DRAFT','ISSUED','VOID','CREDITED')`,
    ),
  ],
);

export const notificationLogs = pgTable(
  "notification_logs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    channel: varchar("channel", { length: 16 }).notNull(),
    recipient: text("recipient").notNull(),
    template: text("template").notNull(),
    status: varchar("status", { length: 16 }).notNull().default("QUEUED"),
    attempts: integer("attempts").notNull().default(0),
    lastError: text("last_error"),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    check(
      "notification_channel_check",
      sql`${t.channel} in ('EMAIL','SMS','WHATSAPP')`,
    ),
    check("notification_status_check", sql`${t.status} in ('QUEUED','SENT','FAILED')`),
  ],
);

export type Order = typeof orders.$inferSelect;
export type OrderItem = typeof orderItems.$inferSelect;
export type Product = typeof products.$inferSelect;
export type InventoryReservation = typeof inventoryReservations.$inferSelect;
export type Payment = typeof payments.$inferSelect;
export type Invoice = typeof invoices.$inferSelect;
export type LedgerEntry = typeof ledgerEntries.$inferSelect;
export type NotificationLog = typeof notificationLogs.$inferSelect;
