import { db } from "@/db/client";
import { orders, payments, inventoryReservations } from "@/db/schema";
import { eq } from "drizzle-orm";
import { sql } from "drizzle-orm";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

export async function lockOrderForUpdate(tx: Tx, orderId: string): Promise<{ id: string; status: string; currency: string } | null> {
  const rows = await tx.execute(sql`SELECT id, status, currency FROM orders WHERE id = ${orderId} FOR UPDATE`);
  const r = (rows as unknown as { rows?: { id: string; status: string; currency: string }[] }).rows ?? (rows as unknown as { id: string; status: string; currency: string }[]);
  const row = (r as { id: string; status: string; currency: string }[])[0];
  if (!row) return null;
  return { id: row.id, status: row.status, currency: row.currency };
}

export async function getPaymentByProviderIntentId(tx: Tx, providerIntentId: string): Promise<{ id: string; orderId: string; status: string; amountMinor: number } | null> {
  const rows = await tx.select().from(payments).where(eq(payments.providerIntentId, providerIntentId)).limit(1);
  if (!rows[0]) return null;
  return { id: rows[0].id, orderId: rows[0].orderId, status: rows[0].status, amountMinor: rows[0].amountMinor };
}

export async function getReservationByOrderId(tx: Tx, orderId: string): Promise<{ id: string; status: string } | null> {
  const rows = await tx.select().from(inventoryReservations).where(eq(inventoryReservations.orderId, orderId)).limit(1);
  if (!rows[0]) return null;
  return { id: rows[0].id, status: rows[0].status };
}

export async function updatePaymentStatus(tx: Tx, id: string, status: string): Promise<void> {
  await tx.update(payments).set({ status, updatedAt: new Date() }).where(eq(payments.id, id));
}

export async function updateOrderStatus(tx: Tx, id: string, status: string): Promise<void> {
  await tx.update(orders).set({ status }).where(eq(orders.id, id));
}

export async function getPaymentByOrderId(tx: Tx, orderId: string): Promise<{ id: string; orderId: string; status: string; amountMinor: number; refundedMinor: number; providerIntentId: string | null } | null> {
  const rows = await tx.select().from(payments).where(eq(payments.orderId, orderId)).limit(1);
  if (!rows[0]) return null;
  return {
    id: rows[0].id,
    orderId: rows[0].orderId,
    status: rows[0].status,
    amountMinor: rows[0].amountMinor,
    refundedMinor: (rows[0] as { refundedMinor?: number }).refundedMinor ?? 0,
    providerIntentId: rows[0].providerIntentId,
  };
}

export async function updatePaymentRefunded(tx: Tx, id: string, refundedMinor: number, status: string): Promise<void> {
  await tx.update(payments).set({ refundedMinor, status, updatedAt: new Date() }).where(eq(payments.id, id));
}


export async function updateReservationStatus(tx: Tx, id: string, status: string): Promise<void> {
  await tx.update(inventoryReservations).set({ status }).where(eq(inventoryReservations.id, id));
}
