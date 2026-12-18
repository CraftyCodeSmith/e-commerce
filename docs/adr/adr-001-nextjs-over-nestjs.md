# ADR-001: Next.js-only over NestJS

**Status:** Accepted  
**Deciders:** Architecture team  
**Date:** 2026-12-18

## Context

The e-commerce platform requires a shared TypeScript domain layer and a single deployment unit to reduce operational complexity. Alternatives included NestJS with a separate API service, which would introduce duplicated domain logic, two runtimes, and inter-service communication overhead.

## Decision

Use Next.js (App Router) as the single application framework for all HTTP concerns (Route Handlers, Server Actions, SSR/ISR pages). Isolate background work in `src/worker.ts` (BullMQ consumers) outside the HTTP handlers.

## Rationale

- Single TypeScript domain layer shared between API and worker.
- One deployment unit (container) simplifies CI/CD and ops.
- Next.js route handlers map cleanly to the REST contract (`/api/checkout`, `/api/webhooks/pay`, `/api/search`, `/api/mcp`).
- `src/worker.ts` keeps BullMQ consumers isolated from the HTTP request lifecycle.

## Consequences

### Positive
- No duplicated domain models between services.
- Simpler local dev (`npm run dev` + `npx tsx src/worker.ts`).
- Type-safe end-to-end contracts via shared types.

### Negative
- Worker must be run as a separate process/container in production.
- Long-running HTTP connections (SSE, large uploads) are bounded by Next.js/Node limits.

## Related

- ADR-002: Qdrant over pgvector
- ADR-003: Immutable snapshots & append-only ledger
