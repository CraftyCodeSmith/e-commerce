# Database Schema & Migration Spec

**Project:** Next.js End-to-End E-Commerce Store  
**Dialect:** PostgreSQL  
**Extension:** `pgcrypto`

---

## 1. Migration Order

Run DDL in dependency order (parents before children). Use `IF NOT EXISTS` for idempotent local dev runs; production migrations should be versioned via a migration tool.

---

## 2. DDL

```sql
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TABLE users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'USER' CHECK (role IN ('USER', 'ADMIN')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE products (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sku_id TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  category TEXT NOT NULL,
  currency CHAR(3) NOT NULL DEFAULT 'INR',
  price_minor BIGINT NOT NULL CHECK (price_minor >= 0),
  tax_bps INT NOT NULL CHECK (tax_bps >= 0),
  remaining_qty INT NOT NULL CHECK (remaining_qty >= 0),
  is_active BOOLEAN NOT NULL DEFAULT true,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_products_active_cat ON products(is_active, category);

CREATE TABLE idempotency_keys (
  scope TEXT NOT NULL,
  key TEXT NOT NULL,
  request_hash TEXT NOT NULL,
  response_snapshot JSONB,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (scope, key)
);
CREATE INDEX idx_idempotency_expires ON idempotency_keys(expires_at);

CREATE TABLE orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id),
  status TEXT NOT NULL CHECK (status IN ('PENDING_PAYMENT', 'PAID', 'CANCELLED', 'REFUNDED')),
  currency CHAR(3) NOT NULL,
  subtotal_minor BIGINT NOT NULL CHECK (subtotal_minor >= 0),
  tax_minor BIGINT NOT NULL CHECK (tax_minor >= 0),
  total_minor BIGINT NOT NULL CHECK (total_minor >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_orders_user_status ON orders(user_id, status, created_at DESC);

CREATE TABLE order_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES products(id),
  sku_id TEXT NOT NULL,
  qty INT NOT NULL CHECK (qty > 0),
  unit_price_minor BIGINT NOT NULL CHECK (unit_price_minor >= 0),
  tax_bps INT NOT NULL CHECK (tax_bps >= 0),
  tax_minor BIGINT NOT NULL CHECK (tax_minor >= 0)
);

CREATE TABLE inventory_reservations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES products(id),
  qty INT NOT NULL CHECK (qty > 0),
  status TEXT NOT NULL CHECK (status IN ('HELD', 'CONFIRMED', 'EXPIRED', 'RELEASED')),
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_reservations_expiry ON inventory_reservations(status, expires_at);

CREATE TABLE payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES orders(id),
  provider TEXT NOT NULL,
  provider_intent_id TEXT UNIQUE,
  status TEXT NOT NULL CHECK (status IN ('INITIATED', 'AUTHORIZED', 'CAPTURED', 'FAILED', 'REFUND_PENDING', 'REFUNDED')),
  amount_minor BIGINT NOT NULL CHECK (amount_minor >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE webhook_events (
  provider TEXT NOT NULL,
  event_id TEXT NOT NULL,
  payload_hash TEXT NOT NULL,
  processed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (provider, event_id)
);

CREATE TABLE ledger_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  account_code TEXT NOT NULL,
  direction TEXT NOT NULL CHECK (direction IN ('DEBIT', 'CREDIT')),
  amount_minor BIGINT NOT NULL CHECK (amount_minor > 0),
  currency CHAR(3) NOT NULL,
  reference_type TEXT NOT NULL,
  reference_id UUID NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_ledger_ref ON ledger_entries(reference_type, reference_id);

CREATE TABLE invoices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_number TEXT NOT NULL UNIQUE,
  order_id UUID NOT NULL UNIQUE REFERENCES orders(id),
  status TEXT NOT NULL CHECK (status IN ('DRAFT', 'ISSUED', 'VOID', 'CREDITED')),
  totals_json JSONB NOT NULL,
  pdf_s3_key TEXT NOT NULL,
  issued_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE notification_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  channel TEXT NOT NULL CHECK (channel IN ('EMAIL', 'SMS', 'WHATSAPP')),
  recipient TEXT NOT NULL,
  template TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('QUEUED', 'SENT', 'FAILED')),
  attempts INT NOT NULL DEFAULT 0,
  last_error TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
```

---

## 3. Schema Notes

| Table | Purpose | Key Constraints |
|---|---|---|
| Table | Purpose | Key Constraints |
|---|---|---|
| `users` | Shopper/admin accounts (Better Auth user table) | Unique email; `role` CHECK |
| `products` | Catalog & stock | `sku_id` unique; `remaining_qty >= 0` |
| `idempotency_keys` | Idempotent checkout/webhook replay | `(scope, key)` PK; expiry index |
| `orders` | Order header | Status CHECK; user+status index |
| `order_items` | Immutable order line snapshots | qty > 0; cascades on order delete |
| `inventory_reservations` | Flash-sale holds with TTL | status CHECK; expiry index |
| `payments` | Payment intent state | `provider_intent_id` unique |
| `webhook_events` | Webhook dedup | `(provider, event_id)` PK |
| `ledger_entries` | Immutable double-entry ledger | `amount_minor > 0`; reference index |
| `invoices` | Generated PDF invoices | Unique invoice number & order |
| `notification_logs` | Multi-channel delivery audit | channel/status CHECK |

> **Better Auth:** `users` (email, `password_hash`, `role`) is the Better Auth user table and is provisioned by Better Auth, not by this application's Drizzle schema (`src/db/schema.ts`). Session/account/verification tables are also Better Auth-owned. There is no custom `refresh_tokens` table or JWT rotation logic; Better Auth handles session creation, rotation, and revocation. The application schema contains only domain tables: `products`, `idempotency_keys`, `orders`, `order_items`, `inventory_reservations`, `payments`, `webhook_events`, `ledger_entries`, `invoices`, and `notification_logs`. `orders.user_id` references the Better Auth user id.

---

## 4. Operational Indexes

- `idx_products_active_cat` — active product lookups by category.
- `idx_idempotency_expires` — TTL sweep of expired idempotency records.
- `idx_orders_user_status` — user order history by status.
- `idx_reservations_expiry` — sweep expired HELD reservations.
- `idx_ledger_ref` — ledger lookups by order/payment reference.
