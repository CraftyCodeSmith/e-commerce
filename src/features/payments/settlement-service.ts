import { db } from "@/db/client";
import { appendLedgerEntries, type LedgerEntryInput } from "@/features/payments/ledger-service";
import {
  lockOrderForUpdate,
  getPaymentByProviderIntentId,
  getReservationByOrderId,
  updatePaymentStatus,
  updateOrderStatus,
  updateReservationStatus,
} from "@/features/payments/settlement-repositories";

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
  return db.transaction(async (tx) => {
    const order = await lockOrderForUpdate(tx, input.orderId);
    if (!order) throw new Error("order not found");
    const payment = await getPaymentByProviderIntentId(tx, input.providerPaymentId);
    if (!payment) throw new Error("payment not found");
    const reservation = await getReservationByOrderId(tx, input.orderId);

    // Payload integrity binding: verified event fields must match stored payment+order.
    if (payment.orderId !== input.orderId) throw new Error("payment/order mismatch");
    if (payment.amountMinor !== input.amountMinor) throw new Error("payment/order mismatch");
    if (order.currency !== input.currency) throw new Error("payment/order mismatch");

    // Idempotency is determined by terminal payment/order status, not webhook_events.
    if (payment.status === "CAPTURED" || payment.status === "FAILED" || payment.status === "REFUNDED" || order.status === "PAID") {
      return {
        idempotent: true,
        paymentStatus: payment.status,
        orderStatus: order.status,
        reservationStatus: reservation?.status ?? "UNKNOWN",
      };
    }

    if (input.eventType === "payment.captured") {
      if (payment.status === "CAPTURED" || payment.status === "REFUNDED" || order.status === "PAID") {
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
      const newRes = reservation && reservation.status === "HELD" ? "CONFIRMED" : (reservation?.status ?? "UNKNOWN");
      return { idempotent: false, paymentStatus: "CAPTURED", orderStatus: "PAID", reservationStatus: newRes };
    } else {
      if (payment.status === "CAPTURED" || payment.status === "REFUNDED" || order.status === "PAID") {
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
      const newRes = reservation && reservation.status === "HELD" ? "RELEASED" : (reservation?.status ?? "UNKNOWN");
      return { idempotent: false, paymentStatus: "FAILED", orderStatus: "CANCELLED", reservationStatus: newRes };
    }
  });
}
