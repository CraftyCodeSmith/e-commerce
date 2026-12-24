import { db } from "@/db/client"
import { orderItems, orders, products } from "@/db/schema"
import { and, desc, eq } from "drizzle-orm"

export type OrderListItem = {
  id: string
  status: string
  currency: string
  subtotalMinor: number
  taxMinor: number
  totalMinor: number
  createdAt: string
}

export type OrderLine = {
  id: string
  skuId: string
  title: string
  unitPriceMinor: number
  qty: number
  subtotalMinor: number
}

export type OrderDetail = {
  order: OrderListItem
  items: OrderLine[]
}

function serializeOrder(row: {
  id: string
  status: string
  currency: string
  subtotalMinor: unknown
  taxMinor: unknown
  totalMinor: unknown
  createdAt: unknown
}): OrderListItem {
  return {
    id: row.id,
    status: row.status,
    currency: row.currency,
    subtotalMinor:
      typeof row.subtotalMinor === "bigint"
        ? Number(row.subtotalMinor)
        : Number(row.subtotalMinor),
    taxMinor:
      typeof row.taxMinor === "bigint" ? Number(row.taxMinor) : Number(row.taxMinor),
    totalMinor:
      typeof row.totalMinor === "bigint" ? Number(row.totalMinor) : Number(row.totalMinor),
    createdAt:
      row.createdAt instanceof Date
        ? row.createdAt.toISOString()
        : String(row.createdAt),
  }
}

export async function listOrdersForUser(
  userId: string,
  limit = 20,
): Promise<OrderListItem[]> {
  const rows = await db
    .select({
      id: orders.id,
      status: orders.status,
      currency: orders.currency,
      subtotalMinor: orders.subtotalMinor,
      taxMinor: orders.taxMinor,
      totalMinor: orders.totalMinor,
      createdAt: orders.createdAt,
    })
    .from(orders)
    .where(eq(orders.userId, userId))
    .orderBy(desc(orders.createdAt))
    .limit(limit)

  return rows.map(serializeOrder)
}

export async function getOrderForUser(
  orderId: string,
  userId: string,
): Promise<OrderDetail | null> {
  const orderRows = await db
    .select()
    .from(orders)
    .where(and(eq(orders.id, orderId), eq(orders.userId, userId)))
    .limit(1)

  if (!orderRows[0]) return null

  const itemRows = await db
    .select({
      id: orderItems.id,
      skuId: orderItems.skuId,
      unitPriceMinor: orderItems.unitPriceMinor,
      qty: orderItems.qty,
      productTitle: products.title,
    })
    .from(orderItems)
    .innerJoin(products, eq(orderItems.productId, products.id))
    .where(eq(orderItems.orderId, orderId))

  return {
    order: serializeOrder(orderRows[0]),
    items: itemRows.map((row) => ({
      id: row.id,
      skuId: row.skuId,
      title: row.productTitle,
      unitPriceMinor:
        typeof row.unitPriceMinor === "bigint"
          ? Number(row.unitPriceMinor)
          : Number(row.unitPriceMinor),
      qty: row.qty,
      subtotalMinor:
        typeof row.unitPriceMinor === "bigint"
          ? Number(row.unitPriceMinor) * row.qty
          : Number(row.unitPriceMinor) * row.qty,
    })),
  }
}
