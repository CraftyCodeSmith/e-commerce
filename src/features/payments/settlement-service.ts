import { db } from "@/db/client";
import { appendLedgerEntries, type LedgerEntryInput } from "@/features/payments/ledger-service";
import { invoices } from "@/db/schema";
import { eq } from "drizzle-orm";
import {
  lockOrderForUpdate,
  getPaymentByProviderIntentId,
  getPaymentByOrderId,
  updatePaymentRefunded,
  getReservationByOrderId,
  updatePaymentStatus,
  updateOrderStatus,
  updateReservationStatus,
} from "@/features/payments/settlement-repositories";
import { enqueueOrderNotification } from "@/features/notifications/order-notification.queue";

export type SettlePaymentInput = {
  providerEventId: string;
  eventType: "payment.captured" | "payment.failed";
  providerPaymentId: string;
  orderId: string;
  amountMinor: number;
  currency: string;
  feeMinor?: number;
};

export type SettlePaymentResult = {
  idempotent: boolean;
  paymentStatus: string;
  orderStatus: string;
  reservationStatus: string;
};

export async function settlePayment(input: SettlePaymentInput): Promise<SettlePaymentResult> {
  if (!Number.isFinite(input.amountMinor) || input.amountMinor <= 0) {
    throw new Error("amountMinor must be > 0");
  }
  const feeMinor = input.feeMinor ?? 0;
  if (feeMinor > input.amountMinor) {
    throw new Error("feeMinor must not exceed amountMinor");
  }
  let shouldNotify = false;
  const result = await db.transaction(async (tx) => {
    const order = await lockOrderForUpdate(tx, input.orderId);
    if (!order) throw new Error("order not found");
    const payment = await getPaymentByProviderIntentId(tx, input.providerPaymentId);
    if (!payment) throw new Error("payment not found");
    const reservation = await getReservationByOrderId(tx, input.orderId);

    // Payload integrity binding: verified event fields must match stored payment+order.
    if (payment.orderId !== input.orderId) throw new Error("payment/order mismatch");
    if (payment.amountMinor !== input.amountMinor) throw new Error("payment/order mismatch");
    if (order.currency !== input.currency) throw new Error("payment/order mismatch");

    const orderIsPaid = order.status === "PAID";

    // Idempotency is determined by terminal payment/order status, not webhook_events.
    if (payment.status === "CAPTURED" || payment.status === "FAILED" || payment.status === "REFUNDED" || orderIsPaid) {
      shouldNotify = orderIsPaid;
      return {
        idempotent: true,
        paymentStatus: payment.status,
        orderStatus: order.status,
        reservationStatus: reservation?.status ?? "UNKNOWN",
      };
    }

    if (input.eventType === "payment.captured") {
      if (payment.status === "CAPTURED" || payment.status === "REFUNDED" || orderIsPaid) {
        shouldNotify = orderIsPaid;
        return {
          idempotent: true,
          paymentStatus: payment.status,
          orderStatus: order.status,
          reservationStatus: reservation?.status ?? "UNKNOWN",
        };
      }
      await updatePaymentStatus(tx, payment.id, "CAPTURED");
      await updateOrderStatus(tx, order.id, "PAID");
      if (reservation && reservation.status === "HELD") {
        await updateReservationStatus(tx, reservation.id, "CONFIRMED");
      }
      const entries: LedgerEntryInput[] = [
        { accountCode: "cash", direction: "DEBIT", amountMinor: input.amountMinor, currency: input.currency },
      ];
      if (input.amountMinor - feeMinor > 0) {
        entries.push({ accountCode: "revenue", direction: "CREDIT", amountMinor: input.amountMinor - feeMinor, currency: input.currency });
      }
      if (feeMinor > 0) {
        entries.push({ accountCode: "fees", direction: "CREDIT", amountMinor: feeMinor, currency: input.currency });
      }
      await appendLedgerEntries(entries, { referenceType: "order", referenceId: input.orderId }, tx);
      shouldNotify = true;
      const newRes = reservation && reservation.status === "HELD" ? "CONFIRMED" : (reservation?.status ?? "UNKNOWN");
      return { idempotent: false, paymentStatus: "CAPTURED", orderStatus: "PAID", reservationStatus: newRes };
    } else {
      if (payment.status === "CAPTURED" || payment.status === "REFUNDED" || orderIsPaid) {
        shouldNotify = orderIsPaid;
        return {
          idempotent: true,
          paymentStatus: payment.status,
          orderStatus: order.status,
          reservationStatus: reservation?.status ?? "UNKNOWN",
        };
      }
      await updatePaymentStatus(tx, payment.id, "FAILED");
      await updateOrderStatus(tx, order.id, "CANCELLED");
      if (reservation && reservation.status === "HELD") {
        await updateReservationStatus(tx, reservation.id, "RELEASED");
      }
      shouldNotify = false;
      const newRes = reservation && reservation.status === "HELD" ? "RELEASED" : (reservation?.status ?? "UNKNOWN");
      return { idempotent: false, paymentStatus: "FAILED", orderStatus: "CANCELLED", reservationStatus: newRes };
    }
  });

  // Enqueue outside the transaction so the enqueue commits independently of the
  // payment outcome; BullMQ retries the payment job on enqueue failure and the
  // deterministic jobId prevents duplicate notification jobs.
  if (shouldNotify) {
    await enqueueOrderNotification(input.orderId, input.providerEventId);
  }

  return result;
}

export type RefundPaymentInput = {
  orderId: string;
  amountMinor: number;
  currency: string;
};

export async function refundPayment(input: RefundPaymentInput): Promise<void> {
  if (input.amountMinor <= 0) throw new Error("amountMinor must be > 0");
  await db.transaction(async (tx) => {
    const order = await lockOrderForUpdate(tx, input.orderId);
    if (!order) throw new Error("order not found");
    const payment = await getPaymentByOrderId(tx, input.orderId);
    if (!payment) throw new Error("payment not found");
    if (payment.amountMinor < payment.refundedMinor + input.amountMinor) {
      throw new Error("refunded_minor exceeds amount_minor");
    }
    const newRefunded = payment.refundedMinor + input.amountMinor;
    const status = newRefunded >= payment.amountMinor ? "REFUNDED" : payment.status;
    await updatePaymentRefunded(tx, payment.id, newRefunded, status);
    if (newRefunded >= payment.amountMinor) {
      await updateOrderStatus(tx, order.id, "REFUNDED");
    }
    await appendLedgerEntries(
      [
        { accountCode: "revenue", direction: "DEBIT", amountMinor: input.amountMinor, currency: input.currency },
        { accountCode: "cash", direction: "CREDIT", amountMinor: input.amountMinor, currency: input.currency },
      ],
      { referenceType: "order", referenceId: input.orderId },
      tx,
    );
    await tx.update(invoices).set({ status: "CREDITED" }).where(eq(invoices.orderId, input.orderId));
  });
}
