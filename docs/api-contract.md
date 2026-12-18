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

### `POST /api/checkout`

Creates an order, holds inventory, and initiates a payment intent.

**Headers**
| Header | Required | Description |
|---|---|---|
| `Authorization: Bearer <session-token>` | Yes | Better Auth session token. |
| `Idempotency-Key: <uuid>` | Yes | Idempotency key; duplicate keys with matching request hash return the stored response snapshot. |
| `Content-Type: application/json` | Yes | — |

**Request Body**
```json
{
  "items": [{ "skuId": "uuid", "qty": 1 }],
  "currency": "INR"
}
```

**Responses**

| Status | Description |
|---|---|
| `201 Created` | Order created, inventory reserved, payment intent initiated. |
| `409 Conflict` | Out of stock, or idempotency key replayed with a mutated payload (hash mismatch). |
| `422 Unprocessable Entity` | Zod validation error on request body. |
| `429 Too Many Requests` | Rate limit exceeded. |

**Success body (example)**
```json
{
  "orderId": "uuid",
  "status": "PENDING_PAYMENT",
  "total_minor": 29900,
  "currency": "INR",
  "paymentIntentId": "pi_...",
  "reservationExpiresAt": "2026-..."
}
```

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
