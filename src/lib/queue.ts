import { Queue } from "bullmq";
import { queueRedis } from "./redis";

export const emailQueue = new Queue("email-queue", {
  connection: queueRedis,
  defaultJobOptions: {
    attempts: 3,
    backoff: { type: "exponential", delay: 2000 },
    removeOnComplete: { count: 1000 },
    removeOnFail: { count: 500, age: 3600 },
  },
});

export const emailDlqQueue = new Queue("email-queue-dlq", {
  connection: queueRedis,
  defaultJobOptions: {
    attempts: 0,
    removeOnComplete: { count: 1000 },
    removeOnFail: { count: 500, age: 3600 },
  },
});

export const inventoryExpiryQueue = new Queue("inventory-expiry-queue", {
  connection: queueRedis,
  defaultJobOptions: {
    attempts: 3,
    backoff: { type: "exponential", delay: 2000 },
    removeOnComplete: { count: 1000 },
    removeOnFail: { count: 500, age: 3600 },
  },
});

export const paymentQueue = new Queue("payment-queue", {
  connection: queueRedis,
  defaultJobOptions: {
    attempts: 3,
    backoff: { type: "exponential", delay: 2000 },
    removeOnComplete: { count: 1000 },
    removeOnFail: { count: 500, age: 3600 },
  },
});

export const notificationQueue = new Queue("notification-queue", {
  connection: queueRedis,
  defaultJobOptions: {
    attempts: 3,
    backoff: { type: "exponential", delay: 2000 },
    removeOnComplete: { count: 1000 },
    removeOnFail: { count: 500, age: 3600 },
  },
});

export type PaymentJobPayload = {
  providerEventId: string;
  eventType: "payment.captured" | "payment.failed";
  providerPaymentId: string;
  orderId: string;
  amountMinor: number;
  currency: string;
  feeMinor?: number;
};

export async function scheduleHoldExpiry(
  reservationId: string,
  expiresAt: Date,
): Promise<void> {
  const delay = Math.max(0, expiresAt.getTime() - Date.now());
  await inventoryExpiryQueue.add(
    "expire-hold",
    { reservationId },
    { jobId: `reservation-${reservationId}`, delay },
  );
}
