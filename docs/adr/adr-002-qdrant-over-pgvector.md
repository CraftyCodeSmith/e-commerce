# ADR-002: Qdrant over pgvector

**Status:** Accepted  
**Deciders:** Architecture team  
**Date:** 2026-12-18

## Context

Semantic product search requires vector similarity search with metadata filtering (in-stock, category, price). Options included PostgreSQL `pgvector` (colocated with primary DB) and Qdrant (dedicated vector store).

## Decision

Use Qdrant as the dedicated vector store for product embeddings, with the collection `catalog_embeddings`.

## Rationale

- Dedicated payload filtering and quantization isolation outside primary Postgres RAM.
- Protects OLTP performance from embedding-index memory pressure.
- Better filter-first semantics for `in_stock: true`, `category`, and `price` constraints before returning candidate IDs.
- Async sync jobs keep Qdrant eventually consistent with PostgreSQL.

## Consequences

### Positive
- Primary Postgres RAM reserved for transactional workload (checkout, ledger, reservations).
- Independent scaling of embedding index.
- Deterministic point IDs keyed by `sku_id` simplify upsert/delete idempotency.

### Negative
- Async sync jobs introduce eventual consistency between PostgreSQL and Qdrant.
- Additional infrastructure component to operate and monitor.

## Related

- ADR-001: Next.js-only over NestJS
- ADR-003: Immutable snapshots & append-only ledger
