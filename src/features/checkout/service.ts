import { db } from "@/db/client"
import {
  idempotencyKeys,
  inventoryReservations,
  orderItems,
  orders,
  products,
} from "@/db/schema"
import { and, eq, inArray, sql } from "drizzle-orm"
import type { CheckoutRequest } from "@/features/checkout/schemas"
import { canonicalHash } from "@/features/checkout/schemas"
import { scheduleHoldExpiry } from "@/lib/queue"

const IDENT_TTL_MS = 24 * 3600 * 1000
const RESERVATION_TTL_MS = 15 * 60 * 1000

export type CheckoutLineResult = {
  skuId: string
  productId: string
  title: string
  unitPriceMinor: number
  currency: string
  qty: number
  subtotalMinor: number
}

export type CheckoutServiceResult = {
  replay: boolean
  statusCode: number
  body: {
    orderId: string
    status: string
    currency: string
    subtotalMinor: number
    taxMinor: number
    totalMinor: number
    itemCount: number
    reservationExpiresAt: string
    lines: CheckoutLineResult[]
  }
  orderId: string
}

export async function runCheckout(
  userId: string,
  idempotencyKey: string,
  request: CheckoutRequest,
): Promise<CheckoutServiceResult> {
  const hash = canonicalHash(request)
  const scope = `checkout:${userId}`
  return await db.transaction(async (tx) => {
    // Reap expired rows for this scope so stale keys don't block retries.
    await tx
      .delete(idempotencyKeys)
      .where(
        and(
          eq(idempotencyKeys.scope, scope),
          sql`${idempotencyKeys.expiresAt} < now()`,
        ),
      )

    const inserted = await tx
      .insert(idempotencyKeys)
      .values({
        scope,
        key: idempotencyKey,
        requestHash: hash,
        expiresAt: new Date(Date.now() + IDENT_TTL_MS),
        status: "PENDING",
      })
      .onConflictDoNothing()
      .returning()

    if (inserted.length === 0) {
      const existing = await tx
        .select()
        .from(idempotencyKeys)
        .where(
          and(
            eq(idempotencyKeys.scope, scope),
            eq(idempotencyKeys.key, idempotencyKey),
          ),
        )
      const row = existing[0]
      if (!row) {
        throw Object.assign(new Error("IDEMPOTENCY_KEY_INVALID"), {
          status: 400,
          code: "IDEMPOTENCY_KEY_INVALID",
        })
      }
      if (row.requestHash !== hash) {
        throw Object.assign(new Error("IDEMPOTENCY_CONFLICT"), {
          status: 409,
          code: "IDEMPOTENCY_CONFLICT",
        })
      }
      return {
        replay: true,
        statusCode: row.statusCode ?? 201,
        body: (row.responseBody as CheckoutServiceResult["body"]) ?? {},
        orderId: (row.responseBody as { orderId?: string })?.orderId ?? "",
      }
    }

    // Resolve skuId -> product rows, locked deterministically by id ascending.
    const skuIds = [...new Set(request.items.map((i) => i.skuId))]
    const locked = await tx
      .select()
      .from(products)
      .where(inArray(products.skuId, skuIds))
      .orderBy(products.id)
      .for("update")

    const bySku = new Map(locked.map((p) => [p.skuId, p]))

    const unavailable: Array<{ skuId: string; reason: string }> = []
    for (const item of request.items) {
      const p = bySku.get(item.skuId)
      if (!p || !p.isActive) {
        unavailable.push({
          skuId: item.skuId,
          reason: p ? "Product unavailable" : "Product not found",
        })
      }
    }
    if (unavailable.length > 0) {
      throw Object.assign(new Error("PRODUCT_UNAVAILABLE"), {
        status: 409,
        code: "PRODUCT_UNAVAILABLE",
        details: unavailable,
      })
    }

    const insufficient: Array<{ skuId: string; reason: string }> = []
    for (const item of request.items) {
      const p = bySku.get(item.skuId)!
      if (Number(p.remainingQty) < item.qty) {
        insufficient.push({ skuId: item.skuId, reason: "Insufficient stock" })
      }
    }
    if (insufficient.length > 0) {
      throw Object.assign(new Error("INSUFFICIENT_STOCK"), {
        status: 409,
        code: "INSUFFICIENT_STOCK",
        details: insufficient,
      })
    }

    for (const item of request.items) {
      const p = bySku.get(item.skuId)!
      const updated = await tx
        .update(products)
        .set({ remainingQty: sql`${products.remainingQty} - ${item.qty}` })
        .where(
          sql`${products.id} = ${p.id} and ${products.remainingQty} >= ${item.qty}`,
        )
        .returning({ id: products.id })
      if (updated.length === 0) {
        throw Object.assign(new Error("INSUFFICIENT_STOCK"), {
          status: 409,
          code: "INSUFFICIENT_STOCK",
        })
      }
    }

    const subtotal = request.items.reduce((s, i) => {
      const p = bySku.get(i.skuId)!
      return s + Number(p.priceMinor) * i.qty
    }, 0)

    const itemCount = request.items.reduce((s, i) => s + i.qty, 0)
    const reservationExpiresAt = new Date(Date.now() + RESERVATION_TTL_MS)

    const [order] = await tx
      .insert(orders)
      .values({
        userId,
        status: "PENDING_PAYMENT",
        currency: request.currency,
        subtotalMinor: subtotal,
        taxMinor: 0,
        totalMinor: subtotal,
        snapshot: request.items.map((i) => {
          const p = bySku.get(i.skuId)!
          return {
            productId: p.id,
            skuId: p.skuId,
            title: p.title,
            unitPriceMinor: Number(p.priceMinor),
            currency: p.currency,
            qty: i.qty,
            subtotalMinor: Number(p.priceMinor) * i.qty,
          }
        }),
      })
      .returning()

    const lines: CheckoutLineResult[] = request.items.map((i) => {
      const p = bySku.get(i.skuId)!
      return {
        skuId: p.skuId,
        productId: p.id,
        title: p.title,
        unitPriceMinor: Number(p.priceMinor),
        currency: p.currency,
        qty: i.qty,
        subtotalMinor: Number(p.priceMinor) * i.qty,
      }
    })

    for (const item of request.items) {
      const p = bySku.get(item.skuId)!
      await tx.insert(orderItems).values({
        orderId: order.id,
        productId: p.id,
        skuId: p.skuId,
        qty: item.qty,
        unitPriceMinor: Number(p.priceMinor),
        taxBps: p.taxBps,
        taxMinor: 0,
      })
      const [reservation] = await tx
        .insert(inventoryReservations)
        .values({
          orderId: order.id,
          productId: p.id,
          qty: item.qty,
          status: "HELD",
          expiresAt: reservationExpiresAt,
        })
        .returning({ id: inventoryReservations.id })
      await scheduleHoldExpiry(reservation.id, reservationExpiresAt)
    }

    const responseBody = {
      orderId: order.id,
      status: "PENDING_PAYMENT",
      currency: request.currency,
      subtotalMinor: subtotal,
      taxMinor: 0,
      totalMinor: subtotal,
      itemCount,
      reservationExpiresAt: reservationExpiresAt.toISOString(),
      lines,
    }
    await tx
      .update(idempotencyKeys)
      .set({ status: "COMPLETE", statusCode: 201, responseBody })
      .where(
        and(
          eq(idempotencyKeys.scope, scope),
          eq(idempotencyKeys.key, idempotencyKey),
        ),
      )

    return {
      replay: false,
      statusCode: 201,
      body: responseBody,
      orderId: order.id,
    }
  })
}
