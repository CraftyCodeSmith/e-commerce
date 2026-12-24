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
