# Functional Requirements Document (FRD)

**Project:** Next.js End-to-End E-Commerce Store

**Architecture:** Next.js (App Router, Server Actions, Route Handlers), Node/TS BullMQ Worker, PostgreSQL, Redis, Elasticsearch, Qdrant, S3

**Scope:** MVP through Flash-Sale Concurrency, Billing, Search/Trending, AI/MCP, and Observability

---

## 1. Roles & Actors

- **Shopper (Guest):** Browses catalog, searches, views trending terms, uses AI recommendations, manages local cart.
- **Shopper (Authenticated):** Completes checkout, views order history, downloads PDF invoices, receives email/SMS/WhatsApp updates, uses order-status MCP tools.
- **Store Admin:** Creates/updates products, SKUs, prices, stock, and flash-sale windows; triggers catalog re-indexing and inspects reconciliation/ledger reports.
- **External Systems:** Payment Gateway (Stripe/Razorpay), SMTP/Transactional Email, SMS/WhatsApp Providers, LLM/Embedding API.

---

## 2. Functional Requirements by Module

### 2.1 Auth, Sessions & RBAC (`FR-AUTH`)

- **`FR-AUTH-01` Registration & Login:** Register/login with email and password; password hashing handled by Better Auth (Argon2id).
- **`FR-AUTH-02` Session Management:** Better Auth issues and manages session tokens; no custom JWT rotation or refresh-token tables are managed by the application. Sessions are stored and revoked via Better Auth's built-in session store.
- **`FR-AUTH-03` Reuse Detection:** Better Auth handles session reuse detection and revocation automatically.
- **`FR-AUTH-04` RBAC:** Enforce `USER` and `ADMIN` role guards across all Server Actions, Route Handlers, and MCP endpoints.
- **`FR-AUTH-05` Rate Limiting:** Apply Redis-backed sliding-window rate limits on login, signup, and password-reset endpoints.

### 2.2 Catalog, Search & Trending Terms (`FR-SRCH`)

- **`FR-SRCH-01` Product Management:** Admins can create, update, archive SKUs, upload images to S3, and configure prices, tax rates, and stock counts.
- **`FR-SRCH-02` Lexical & Faceted Search:** Serve typo-tolerant keyword search, category/price/stock facets, and autocomplete from **Elasticsearch**.
- **`FR-SRCH-03` Cache-Aside Reads:** Cache hot product detail and category pages in **Redis** with explicit TTLs and invalidation on SKU updates.
- **`FR-SRCH-04` Trending Queries Pipeline:** Every search request asynchronously enqueues a `SearchRecorded` job to BullMQ. Workers increment hourly/daily Redis `ZSET` buckets (`ZINCRBY`) and expose top-K trending queries separate from global popular queries.
- **`FR-SRCH-05` Search Sync:** Catalog writes in PostgreSQL enqueue a job to upsert/delete the corresponding document in Elasticsearch.

### 2.3 Cart, Checkout & Flash-Sale Concurrency (`FR-CHK`)

- **`FR-CHK-01` Cart Persistence:** Support guest cart merging into authenticated user carts on login.
- **`FR-CHK-02` Idempotent Checkout:** `POST /api/checkout` requires an `Idempotency-Key` header. Duplicate keys with matching request hashes return the stored response snapshot from `idempotency_keys`.
- **`FR-CHK-03` Atomic Stock Reservation:** Reserve inventory inside a PostgreSQL transaction using conditional atomic decrements (`remaining_qty >= qty`) and create an `inventory_reservations` row in `HELD` status with `expires_at`.
- **`FR-CHK-04` Flash-Sale TTL Expiry:** Set a matching Redis TTL/sweeper job to transition unpaid `HELD` reservations to `EXPIRED` and restore `remaining_qty` automatically.
- **`FR-CHK-05` Immutable Order Snapshots:** Capture `unit_price`, `tax_rate`, `tax_amount`, discounts, and `currency` inside `order_items` at checkout so future catalog edits never alter historical orders.

### 2.4 Billing, Payments & Double-Entry Ledger (`FR-PAY`)

- **`FR-PAY-01` Payment Intent:** Create a payment intent via `PaymentGatewayPort` (Stripe/Razorpay) and store the order as `PENDING_PAYMENT`.
- **`FR-PAY-02` Raw-Body Webhook Verification:** `POST /api/webhooks/pay` reads raw request bytes (`await req.text()`), verifies HMAC-SHA256 signature, and returns `200 OK` quickly without running heavy settlement inline.
- **`FR-PAY-03` Webhook Deduplication:** Insert `(provider, event_id)` into `webhook_events` using `ON CONFLICT DO NOTHING`. Duplicate events are ignored safely.
- **`FR-PAY-04` Settlement State Machine:** BullMQ payment worker locks the order row, transitions `Payment` (`INITIATED -> CAPTURED` or `FAILED`), `Order` (`PENDING_PAYMENT -> PAID` or `CANCELLED`), and `Reservation` (`HELD -> CONFIRMED` or `RELEASED`).
- **`FR-PAY-05` Double-Entry Ledger:** Every capture, fee, and refund appends balanced debit/credit rows to the immutable `ledger_entries` table.
- **`FR-PAY-06` Reconciliation Job:** Periodic worker polls the payment gateway for orders stuck in `PENDING_PAYMENT` past threshold and reconciles state drift.
- **`FR-PAY-07` Refunds & Credit Notes:** Admins can initiate full/partial refunds via `PaymentGatewayPort`, generating balanced reversal ledger entries and a `CREDITED` invoice/credit note.

### 2.5 Invoices & Multi-Channel Notifications (`FR-NTF`)

- **`FR-NTF-01` PDF Invoice Generation:** On `OrderPaid`, a BullMQ worker renders an immutable PDF invoice from the order snapshot, uploads it to **S3**, and stores `pdf_s3_key` in `invoices` (`ISSUED`).
- **`FR-NTF-02` Email Dispatch:** Send order confirmation and signed/presigned PDF invoice link via `SmtpEmailAdapter`.
- **`FR-NTF-03` SMS / WhatsApp Dispatch:** Send OTP and order status template messages via `SmsAdapter` / `WhatsAppAdapter`, honoring user opt-in flags.
- **`FR-NTF-04` Retry & Audit Log:** Transient delivery failures retry with exponential backoff in BullMQ; all attempts and outcomes are written to `notification_logs`.

### 2.6 AI Recommendations, Qdrant Sync & MCP (`FR-AI`)

- **`FR-AI-01` Async Vector Sync:** SKU create/update events enqueue a BullMQ job that fetches product text from PostgreSQL, generates embeddings via the LLM/Embedding API, and upserts points into Qdrant (`catalog_embeddings`) using `sku_id` as the deterministic point ID.
- **`FR-AI-02` Metadata Filtering:** Qdrant queries filter payloads by `in_stock: true`, `category`, and `price` constraints before returning candidate IDs.
- **`FR-AI-03` Live Grounding:** Before returning AI recommendations, the server re-checks live price and stock status from PostgreSQL to prevent recommending out-of-stock or stale-priced items.
- **`FR-AI-04` Structured Output & Guardrails:** Validate all recommendation responses with **Zod** schemas and enforce per-request token, latency, and timeout caps.
- **`FR-AI-05` MCP Tool Exposure:** Expose read-only, schema-validated, user-scoped tools at `POST /api/mcp`: `search_catalog`, `get_product_availability`, and `get_order_status`.

---

## 3. Non-Functional Requirements (NFRs)

- **Consistency & Integrity:** Zero overselling under concurrent flash-sale checkout; every financial event must produce balanced ledger entries (`sum(debits) == sum(credits)`).
- **Security:** HTTPS/TLS termination at Nginx, strict CSP/CORS headers, Argon2id password hashing, HMAC webhook verification, Zod input validation on every boundary, and parameterized SQL queries.
- **Resilience:** Circuit breakers and timeouts on payment, notification, and LLM adapters; graceful degradation if Qdrant or Elasticsearch is temporarily unreachable.
- **Observability:** Structured JSON logs with `correlation_id`, Prometheus/Grafana metrics (RED metrics, queue depth, cache hit rate, oversell counter), and health-check endpoints (`/api/health`).
- **Deployment:** Containerized local dev (Docker Compose) and production Linux deployment with automated CI/CD, S3 backups, and Nginx reverse proxy.

---

## 4. Acceptance Criteria Checklist (Release Gate)

- [ ] Duplicate `POST /api/checkout` with the same `Idempotency-Key` creates exactly one order and one reservation.
- [ ] 100 concurrent checkout requests for 10 flash-sale units result in exactly 10 `HELD` reservations and 90 clean out-of-stock responses.
- [ ] Replaying the same signed payment webhook payload 5 times results in 1 order transition, 1 ledger entry pair, and 1 invoice PDF.
- [ ] Changing a product's price or tax rate does not mutate existing rows in `order_items` or previously generated PDFs in S3.
- [ ] AI recommendation responses never include an out-of-stock SKU after a simulated sell-out.
