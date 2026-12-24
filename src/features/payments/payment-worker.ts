import { Job } from "bullmq";
import { settlePayment } from "@/features/payments/settlement-service";
import { paymentQueue } from "@/lib/queue";
import type { PaymentJobPayload } from "@/lib/queue";

export async function processPaymentJob(job: Job<PaymentJobPayload>): Promise<void> {
  const payload = job.data;
  await settlePayment({
    providerEventId: payload.providerEventId,
    eventType: payload.eventType,
    providerPaymentId: payload.providerPaymentId,
    orderId: payload.orderId,
    amountMinor: payload.amountMinor,
    currency: payload.currency,
    feeMinor: payload.feeMinor,
  });
}

export async function enqueuePaymentJob(payload: PaymentJobPayload): Promise<void> {
  if (typeof payload.currency !== "string" || payload.currency.length !== 3) {
    throw new Error("currency must be a 3-letter code");
  }
  if (!Number.isSafeInteger(payload.amountMinor) || payload.amountMinor <= 0) {
    throw new Error("amountMinor must be a safe positive integer");
  }
  if (payload.feeMinor !== undefined) {
    if (!Number.isSafeInteger(payload.feeMinor) || payload.feeMinor < 0) {
      throw new Error("feeMinor must be a non-negative safe integer");
    }
    if (payload.feeMinor > payload.amountMinor) {
      throw new Error("feeMinor must not exceed amountMinor");
    }
  }
  await paymentQueue.add("settle-payment", payload, {
    jobId: `payment-${payload.providerEventId}`,
  });
}
