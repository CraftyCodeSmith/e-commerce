import { db } from "@/db/client";
import { orders, payments } from "@/db/schema";
import { and, eq, lt } from "drizzle-orm";

import { enqueuePaymentJob } from "@/features/payments/payment-worker";
import { RazorpayAdapter } from "@/features/payments/adapters/razorpay/razorpay-adapter";

export async function reconcileStuckOrders(options?: {
  olderThanMinutes?: number;
  limit?: number;
  offset?: number;
}): Promise<{
  checked: number;
  reconciled: number;
  orderIds: string[];
}> {
  const olderThanMinutes = options?.olderThanMinutes ?? 60;
  const limit = options?.limit ?? 50;
  const offset = options?.offset ?? 0;
  const cutoff = new Date(Date.now() - olderThanMinutes * 60 * 1000);
  const stuck = await db
    .select({
      orderId: orders.id,
      providerIntentId: payments.providerIntentId,
      amountMinor: payments.amountMinor,
      currency: orders.currency,
    })
    .from(orders)
    .innerJoin(payments, eq(payments.orderId, orders.id))
    .where(
      and(
        eq(orders.status, "PENDING_PAYMENT"),
        eq(payments.status, "INITIATED"),
        lt(orders.createdAt, cutoff),
      ),
    )
    .limit(limit)
    .offset(offset);

  const orderIds: string[] = stuck.map((r) => r.orderId);
  let reconciled = 0;

  let adapter: RazorpayAdapter | null = null;
  try {
    adapter = new RazorpayAdapter();
  } catch {
    adapter = null;
  }

  if (!adapter) {
    return { checked: stuck.length, reconciled, orderIds };
  }

  for (const row of stuck) {
    if (!row.providerIntentId) continue;
    try {
      const gatewayPayment = await adapter.getPayment(row.providerIntentId);
      if (gatewayPayment.status === "captured") {
        await enqueuePaymentJob({
          providerEventId: `reconcile-${row.providerIntentId}`,
          eventType: "payment.captured",
          providerPaymentId: row.providerIntentId,
          orderId: row.orderId,
          amountMinor: row.amountMinor,
          currency: row.currency,
        });
        reconciled++;
      } else if (gatewayPayment.status === "failed") {
        await enqueuePaymentJob({
          providerEventId: `reconcile-${row.providerIntentId}`,
          eventType: "payment.failed",
          providerPaymentId: row.providerIntentId,
          orderId: row.orderId,
          amountMinor: row.amountMinor,
          currency: row.currency,
        });
        reconciled++;
      }
    } catch {
      // Provider verification unavailable for this order; skip.
    }
  }

  return { checked: stuck.length, reconciled, orderIds };
}
