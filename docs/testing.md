# Test & Load-Test Strategy

**Project:** Next.js End-to-End E-Commerce Store  
**Status:** Draft

---

## 1. Unit Tests

- Tax/discount calculation accuracy.
- Ledger debit/credit equality assertions (`sum(debits) == sum(credits)`).
- State transition guards (reservation, order, payment, invoice).
- Zod schema rejections on malformed request bodies.

---

## 2. Integration Tests

Run against Testcontainers or ephemeral Postgres/Redis.

- Transaction rollback on failed checkout (no orphan orders/reservations).
- `Idempotency-Key` replay:
  - Identical payload → returns stored response snapshot, no duplicate order.
  - Mutated payload → `409 Conflict` idempotency hash mismatch.
- Raw-body HMAC verification:
  - Valid signature → `200 OK`.
  - Tampered body → `400 Bad Request`.
  - Stale timestamp → `400 Bad Request`.

---

## 3. Concurrency & Load Tests (k6 / artillery / worker script)

### Flash-sale stock race
- 100 concurrent `POST /api/checkout` requests against 10 flash-sale units.
- Assert exactly 10 `HELD` reservations.
- Assert 0 oversells.
- Assert `products.remaining_qty = 0`.

### Webhook idempotency
- 5x replay of identical signed webhook payload.
- Assert 1 `PAID` order transition.
- Assert 1 balanced ledger entry pair.
- Assert 1 invoice PDF generated.

---

## 4. AI Grounding Evals

Fixed prompt fixture set asserting:
- Out-of-stock SKUs are excluded from recommendations.
- Prices match PostgreSQL snapshots (live grounding re-check).
- Malformed LLM JSON falls back cleanly (Zod validation, default safe response).
