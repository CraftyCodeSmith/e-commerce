import { db } from "@/db/client";
import {
  inventoryReservations,
  orders,
  products,
} from "@/db/schema";
import { and, eq, lte, sql } from "drizzle-orm";

export async function expireExpiredHolds(now: Date = new Date()): Promise<{
  expiredCount: number;
  restoredQty: number;
}> {
  return await db.transaction(async (tx) => {
    const candidates = await tx
      .select({
        reservationId: inventoryReservations.id,
        productId: inventoryReservations.productId,
        qty: inventoryReservations.qty,
      })
      .from(inventoryReservations)
      .innerJoin(orders, eq(orders.id, inventoryReservations.orderId))
      .where(
        and(
          eq(inventoryReservations.status, "HELD"),
          lte(inventoryReservations.expiresAt, now),
          eq(orders.status, "PENDING_PAYMENT"),
        ),
      );

    let expiredCount = 0;
    let restoredQty = 0;

    for (const c of candidates) {
      const updated = await tx
        .update(inventoryReservations)
        .set({ status: "EXPIRED" })
        .where(
          and(
            eq(inventoryReservations.id, c.reservationId),
            eq(inventoryReservations.status, "HELD"),
          ),
        )
        .returning({ id: inventoryReservations.id });

      if (updated.length === 0) continue;

      await tx
        .update(products)
        .set({ remainingQty: sql`${products.remainingQty} + ${c.qty}` })
        .where(eq(products.id, c.productId));

      expiredCount += 1;
      restoredQty += c.qty;
    }

    return { expiredCount, restoredQty };
  });
}
