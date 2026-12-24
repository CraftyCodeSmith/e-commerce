# API Contract & Error Spec

**Project:** Next.js End-to-End E-Commerce Store  
**Scope:** Checkout, Webhooks, Search, MCP endpoints  
**Status:** Draft

---

## 1. Unified Error Envelope

All HTTP error responses use a consistent envelope:

```json
{
  "error": {
    "code": "CONFLICT_OUT_OF_STOCK",
    "message": "Insufficient flash-sale inventory for requested quantity",
    "correlation_id": "req_01J...",
    "details": [{ "field": "items[0].sku_id", "reason": "remaining_qty < 1" }]
  }
}
```

| Field | Type | Description |
|---|---|---|
| `error.code` | `string` | Stable, machine-readable error identifier (e.g. `CONFLICT_OUT_OF_STOCK`, `VALIDATION_ERROR`, `IDEMOTENCY_HASH_MISMATCH`, `INVALID_SIGNATURE`, `TOO_MANY_REQUESTS`). |
| `error.message` | `string` | Human-readable description suitable for UI display. |
| `error.correlation_id` | `string` | Request-scoped ID propagated to logs for tracing. |
| `error.details[]` | `array` | Optional field-level validation/violation entries (`field`, `reason`). |

---

## 2. Endpoints

## 2. Endpoints

### Checkout (Server Action)

Checkout is exposed as a Next.js Server Action (`checkoutAction` in
`src/features/checkout/actions.ts`), not an HTTP endpoint. The cart page and
checkout form invoke it directly; there is no `POST /api/checkout` route.

**Request**
```ts
{
  idempotencyKey: string,   // uuid, unique per checkout attempt
  items: [{ skuId: string, qty: number }],  // qty positive integer, non-empty
  currency?: string,         // 3 letters, defaults to "INR"
}
```
`skuId` is the public product SKU (never the internal `productId`). Duplicate
`skuId` lines are summed before hashing so retries are stable.

**Success**
```ts
{
  ok: true,
  replay: boolean,
  orderId: string,
  status: "PENDING_PAYMENT",
  currency: string,
  subtotalMinor: number,
  taxMinor: number,
  totalMinor: number,
  itemCount: number,
  reservationExpiresAt: string,  // ISO string
}
```

**Errors** (`{ ok: false, error: { code, message, retryAfterSeconds?, details? } }`)
| Code | Meaning |
|---|---|
| `UNAUTHENTICATED` | No session |
| `EMAIL_NOT_VERIFIED` | Session email not verified |
| `VALIDATION_ERROR` | Invalid request body |
| `IDEMPOTENCY_KEY_INVALID` | Missing or malformed idempotency key |
| `IDEMPOTENCY_CONFLICT` | Reused key with a different payload hash |
| `PRODUCT_UNAVAILABLE` | One or more SKUs missing/inactive |
| `INSUFFICIENT_STOCK` | Not enough stock for one or more lines |
| `RATE_LIMITED` | Per-user or per-IP limit exceeded |
| `INTERNAL_ERROR` | Unexpected failure |

Pricing is re-read from the database; client prices are not trusted. Tax stays 0
(total equals subtotal). No payment intent is created — payment intent creation
is deferred. Stock is reserved for 15 minutes and idempotency rows live for 24
hours under the scope `checkout:${userId}`.

Retained HTTP routes: `/api/auth/[...all]` (Better Auth), `/api/payments/webhook`
(Razorpay HMAC), `/api/health`.

Removed routes: `/api/cart`, `/api/checkout`, `/api/catalog`, `/api/catalog/[skuId]`,
`/api/catalog/categories`, `/api/auth/resend-verification`. Catalog and cart are
served by Server Components / Server Actions instead.

---

### `POST /api/webhooks/pay`

Payment gateway webhook. Verifies HMAC signature over the raw body, then enqueues settlement.

**Headers**
| Header | Required | Description |
|---|---|---|
| `x-signature-hmac: <hex>` | Yes | HMAC-SHA256 signature over the raw request body. |
| `x-event-id: <provider_event_id>` | Yes | Provider event ID used for idempotent dedup. |
| `Content-Type: application/json` | Yes | — |

**Request Body** — Raw JSON string, read via `await req.text()` before parsing.

**Responses**

| Status | Description |
|---|---|
| `200 OK` | Accepted or deduplicated (no-op for duplicates). |
| `400 Bad Request` | Invalid signature or malformed body. |

---

### `GET /api/search`

Catalog search with facets and pagination.

**Query Parameters**
| Param | Type | Description |
|---|---|---|
| `q` | `string` | Free-text query (e.g. `rain+jacket`). |
| `category` | `string` | Category filter (e.g. `apparel`). |
| `maxPrice` | `number` | Maximum price in minor units (e.g. `3000`). |
| `inStock` | `boolean` | Filter to stocked items only. |
| `cursor` | `string` | Opaque pagination cursor. |

**Response**
```json
{
  "items": [...],
  "facets": {...},
  "trendingTerms": [...],
  "nextCursor": "..."
}
```

---

### `POST /api/mcp`

Read-only Model Context Protocol tool endpoint.

**Headers**
| Header | Required | Description |
|---|---|---|
| `Authorization: Bearer <session-token>` | Yes | Better Auth session token or scoped service token. |

**Tools**
| Tool | Description |
|---|---|
| `search_catalog` | Search catalog with Zod-validated inputs/outputs. |
| `get_product_availability` | Check live stock/price for a SKU. |
| `get_order_status` | Retrieve order status for the authenticated user. |

All tools are read-only with Zod-validated inputs and outputs.

---

## 3. Authentication

All authenticated endpoints use Better Auth session tokens (`Authorization: Bearer <session-token>`). Better Auth handles session creation, rotation, and revocation; no custom JWT or refresh-token tables are managed by the application.

## 4. Correlation & Tracing

Every request carries a `correlation_id` propagated through HTTP handlers, BullMQ workers, ledger entries, and notification logs. Use it to correlate logs across the Next.js app, worker, PostgreSQL, Redis, and external adapters.
