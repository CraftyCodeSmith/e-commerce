# State Transition & Edge-Case Matrix

**Project:** Next.js End-to-End E-Commerce Store  
**Scope:** Order, reservation, payment, invoice lifecycle  
**Status:** Draft

---

## 1. State Transition Matrix

| Entity | From State | Event | To State | Guard / Lock | Side Effects |
|---|---|---|---|---|---|
| Reservation | `HELD` | `PaymentCaptured` | `CONFIRMED` | Row lock on `order_id` | Enqueue invoice + notification |
| Reservation | `HELD` | `TTL_EXPIRED` | `EXPIRED` | `expires_at <= now()` | Restore `products.remaining_qty` |
| Reservation | `HELD` | `PaymentFailed` | `RELEASED` | Order not `PAID` | Restore `products.remaining_qty` |
| Order | `PENDING_PAYMENT` | `PaymentCaptured` | `PAID` | Unique `webhook_events` | Append balanced `ledger_entries` |
| Order | `PENDING_PAYMENT` | `ReservationExpired` | `CANCELLED` | No capture recorded | Cancel gateway intent if open |
| Order | `PAID` | `RefundSettled` | `REFUNDED` | Refund <= captured | Append reversal ledger + credit note |
| Payment | `INITIATED` | `WebhookCaptured` | `CAPTURED` | Valid HMAC + `event_id` | Trigger order settlement |
| Invoice | `DRAFT` | `OrderPaid` | `ISSUED` | Snapshot exists | Upload PDF to S3, email link |

---

## 2. Race-Condition Rules

### Late payment after reservation expiry
Either reject or auto-refund at gateway reconciliation, or re-acquire stock via an atomic check before marking `PAID`. Never silently oversell.

### Out-of-order / duplicate webhooks
- Deduplicate on `(provider, event_id)` using `webhook_events` PK.
- Enforce monotonic state transitions: `FAILED` must not overwrite `CAPTURED`.

### Partial refunds
Track cumulative `refunded_minor` against `amount_minor` with a `CHECK (refunded_minor <= amount_minor)` guard.
