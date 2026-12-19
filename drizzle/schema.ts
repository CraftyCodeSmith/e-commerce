import { pgTable, index, check, uuid, text, varchar, bigint, timestamp, integer, foreignKey, unique, boolean, jsonb, primaryKey } from "drizzle-orm/pg-core"
import { sql } from "drizzle-orm"



export const ledgerEntries = pgTable("ledger_entries", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	accountCode: text("account_code").notNull(),
	direction: varchar({ length: 16 }).notNull(),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	amountMinor: bigint("amount_minor", { mode: "number" }).notNull(),
	currency: varchar({ length: 3 }).notNull(),
	referenceType: text("reference_type").notNull(),
	referenceId: uuid("reference_id").notNull(),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
	index("idx_ledger_ref").using("btree", table.referenceType.asc().nullsLast().op("text_ops"), table.referenceId.asc().nullsLast().op("text_ops")),
	check("ledger_direction_check", sql`(direction)::text = ANY ((ARRAY['DEBIT'::character varying, 'CREDIT'::character varying])::text[])`),
	check("ledger_amount_check", sql`amount_minor > 0`),
]);

export const notificationLogs = pgTable("notification_logs", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	channel: varchar({ length: 16 }).notNull(),
	recipient: text().notNull(),
	template: text().notNull(),
	status: varchar({ length: 16 }).default('QUEUED').notNull(),
	attempts: integer().default(0).notNull(),
	lastError: text("last_error"),
	updatedAt: timestamp("updated_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
	check("notification_channel_check", sql`(channel)::text = ANY ((ARRAY['EMAIL'::character varying, 'SMS'::character varying, 'WHATSAPP'::character varying])::text[])`),
	check("notification_status_check", sql`(status)::text = ANY ((ARRAY['QUEUED'::character varying, 'SENT'::character varying, 'FAILED'::character varying])::text[])`),
]);

export const orders = pgTable("orders", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	userId: uuid("user_id").notNull(),
	status: varchar({ length: 32 }).notNull(),
	currency: varchar({ length: 3 }).notNull(),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	subtotalMinor: bigint("subtotal_minor", { mode: "number" }).notNull(),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	taxMinor: bigint("tax_minor", { mode: "number" }).notNull(),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	totalMinor: bigint("total_minor", { mode: "number" }).notNull(),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
	index("idx_orders_user_status").using("btree", table.userId.asc().nullsLast().op("uuid_ops"), table.status.asc().nullsLast().op("text_ops"), table.createdAt.asc().nullsLast().op("uuid_ops")),
	check("orders_status_check", sql`(status)::text = ANY ((ARRAY['PENDING_PAYMENT'::character varying, 'PAID'::character varying, 'CANCELLED'::character varying, 'REFUNDED'::character varying])::text[])`),
	check("orders_subtotal_check", sql`subtotal_minor >= 0`),
	check("orders_tax_check", sql`tax_minor >= 0`),
	check("orders_total_check", sql`total_minor >= 0`),
]);

export const inventoryReservations = pgTable("inventory_reservations", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	orderId: uuid("order_id").notNull(),
	productId: uuid("product_id").notNull(),
	qty: integer().notNull(),
	status: varchar({ length: 16 }).notNull(),
	expiresAt: timestamp("expires_at", { withTimezone: true, mode: 'string' }).notNull(),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
	index("idx_reservations_expiry").using("btree", table.status.asc().nullsLast().op("text_ops"), table.expiresAt.asc().nullsLast().op("text_ops")),
	foreignKey({
			columns: [table.orderId],
			foreignColumns: [orders.id],
			name: "inventory_reservations_order_id_orders_id_fk"
		}).onDelete("cascade"),
	foreignKey({
			columns: [table.productId],
			foreignColumns: [products.id],
			name: "inventory_reservations_product_id_products_id_fk"
		}),
	check("reservations_status_check", sql`(status)::text = ANY ((ARRAY['HELD'::character varying, 'CONFIRMED'::character varying, 'EXPIRED'::character varying, 'RELEASED'::character varying])::text[])`),
	check("reservations_qty_check", sql`qty > 0`),
]);

export const products = pgTable("products", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	skuId: text("sku_id").notNull(),
	title: text().notNull(),
	description: text().notNull(),
	category: text().notNull(),
	currency: varchar({ length: 3 }).default('INR').notNull(),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	priceMinor: bigint("price_minor", { mode: "number" }).notNull(),
	taxBps: integer("tax_bps").notNull(),
	remainingQty: integer("remaining_qty").notNull(),
	isActive: boolean("is_active").default(true).notNull(),
	updatedAt: timestamp("updated_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
	index("idx_products_active_cat").using("btree", table.isActive.asc().nullsLast().op("text_ops"), table.category.asc().nullsLast().op("text_ops")),
	unique("products_sku_id_unique").on(table.skuId),
]);

export const invoices = pgTable("invoices", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	invoiceNumber: text("invoice_number").notNull(),
	orderId: uuid("order_id").notNull(),
	status: varchar({ length: 16 }).notNull(),
	totalsJson: jsonb("totals_json").notNull(),
	pdfS3Key: text("pdf_s3_key").notNull(),
	issuedAt: timestamp("issued_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
	foreignKey({
			columns: [table.orderId],
			foreignColumns: [orders.id],
			name: "invoices_order_id_orders_id_fk"
		}),
	unique("invoices_invoice_number_unique").on(table.invoiceNumber),
	unique("invoices_order_id_unique").on(table.orderId),
	check("invoices_status_check", sql`(status)::text = ANY ((ARRAY['DRAFT'::character varying, 'ISSUED'::character varying, 'VOID'::character varying, 'CREDITED'::character varying])::text[])`),
]);

export const orderItems = pgTable("order_items", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	orderId: uuid("order_id").notNull(),
	productId: uuid("product_id").notNull(),
	skuId: text("sku_id").notNull(),
	qty: integer().notNull(),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	unitPriceMinor: bigint("unit_price_minor", { mode: "number" }).notNull(),
	taxBps: integer("tax_bps").notNull(),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	taxMinor: bigint("tax_minor", { mode: "number" }).notNull(),
}, (table) => [
	foreignKey({
			columns: [table.orderId],
			foreignColumns: [orders.id],
			name: "order_items_order_id_orders_id_fk"
		}).onDelete("cascade"),
	foreignKey({
			columns: [table.productId],
			foreignColumns: [products.id],
			name: "order_items_product_id_products_id_fk"
		}),
	check("order_items_qty_check", sql`qty > 0`),
	check("order_items_unit_price_check", sql`unit_price_minor >= 0`),
	check("order_items_tax_bps_check", sql`tax_bps >= 0`),
	check("order_items_tax_check", sql`tax_minor >= 0`),
]);

export const payments = pgTable("payments", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	orderId: uuid("order_id").notNull(),
	provider: text().notNull(),
	providerIntentId: text("provider_intent_id"),
	status: varchar({ length: 32 }).notNull(),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	amountMinor: bigint("amount_minor", { mode: "number" }).notNull(),
	updatedAt: timestamp("updated_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
	foreignKey({
			columns: [table.orderId],
			foreignColumns: [orders.id],
			name: "payments_order_id_orders_id_fk"
		}),
	unique("payments_provider_intent_id_unique").on(table.providerIntentId),
]);

export const webhookEvents = pgTable("webhook_events", {
	provider: text().notNull(),
	eventId: text("event_id").notNull(),
	payloadHash: text("payload_hash").notNull(),
	processedAt: timestamp("processed_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
	primaryKey({ columns: [table.provider, table.eventId], name: "webhook_events_provider_event_id_pk"}),
]);

export const idempotencyKeys = pgTable("idempotency_keys", {
	scope: text().notNull(),
	key: text().notNull(),
	requestHash: text("request_hash").notNull(),
	responseSnapshot: jsonb("response_snapshot"),
	expiresAt: timestamp("expires_at", { withTimezone: true, mode: 'string' }).notNull(),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
	index("idx_idempotency_expires").using("btree", table.expiresAt.asc().nullsLast().op("timestamptz_ops")),
	primaryKey({ columns: [table.scope, table.key], name: "idempotency_keys_scope_key_pk"}),
]);
