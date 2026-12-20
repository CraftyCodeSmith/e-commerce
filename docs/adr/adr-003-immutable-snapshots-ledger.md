# ADR-003: Immutable snapshots & append-only ledger

**Status:** Accepted  
**Deciders:** Architecture team  
**Date:** 2026-12-18

## Context

Prices, tax rates, and stock change over time. Historical orders, invoices, and chargebacks must remain auditable without mutating past records. Refunds and disputes require an immutable financial trail.

## Decision

Store price/tax snapshots inside `order_items` at checkout (unit_price_minor, tax_bps, tax_minor). Maintain an append-only `ledger_entries` table where every capture, fee, and refund appends balanced debit/credit rows. Never mutate historical orders or previously generated invoice PDFs.

## Rationale

- Auditable chargebacks and refunds without rewriting history.
- Balanced ledger entries (`sum(debits) == sum(credits)`) enable reconciliation.
- Invoice PDFs remain immutable after issuance; price/tax changes never alter historical `order_items` or S3 PDFs.

## Consequences

### Positive
- Full audit trail for financial events.
- Catalog price/tax edits are safe for historical data.
- Reconciliation jobs can recompute balances from append-only ledger.

### Negative
- Storage grows append-only; requires archival/retention policy long-term.
- Current product price must always be re-read from `products`, not inferred from orders.

## Related

- ADR-001: Next.js-only over NestJS
- ADR-002: Qdrant over pgvector
