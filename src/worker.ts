/**
 * BullMQ background worker (ADR-001: isolated from HTTP handlers).
 *
 * Consumes `email-queue`, sends auth emails via Brevo, persists delivery
 * lifecycle to Postgres, and dead-letters terminal failures to
 * `email-queue-dlq` plus `email_dlq_entries`.
 *
 * Run locally: npx tsx src/worker.ts
 * In production run as a separate container/service with a restart policy.
 */

import { Worker, type Job } from "bullmq";
import { emailDlqQueue, inventoryExpiryQueue, notificationQueue } from "@/lib/queue";
import { queueRedis } from "@/lib/redis";
import { processPaymentJob } from "@/features/payments/payment-worker";
import { pgClient } from "@/db/client";
import { reconcileStuckOrders } from "@/features/payments/reconciliation-service";
import { paymentQueue } from "@/lib/queue";
import { expireExpiredHolds } from "@/features/inventory/expiry-service";
import { processOrderNotificationJob } from "@/features/notifications/order-notification.processor";
import {
  markEmailDeliveryAttempt,
  markEmailDeliverySent,
  markEmailDeliveryDeadLettered,
  createDlqEntry,
  recipientMasked,
} from "@/lib/email-deliveries";
import { sendBrevoEmail } from "@/lib/brevo";
import {
  renderVerifyEmail,
  renderPasswordReset,
  renderPasswordChanged,
} from "@/lib/email-templates";
import type { EmailJobPayload } from "@/lib/email-jobs";
import type { PaymentJobPayload } from "@/lib/queue";

const MAX_ATTEMPTS = 3;

const renderers: Record<
  EmailJobPayload["template"],
  (params: { name: string; url: string }) => ReturnType<typeof renderVerifyEmail>
> = {
  "verify-email": renderVerifyEmail,
  "password-reset": renderPasswordReset,
  "password-changed": renderPasswordChanged,
};

function logJob(jobId: string | undefined, template: string, status: string) {
  console.log(
    `[email-worker] job=${jobId ?? "unknown"} template=${template} status=${status}`,
  );
}

async function moveToDlq(
  job: Job<EmailJobPayload>,
  error: Error,
  attemptsMade: number,
) {
  const { template, to, name, url } = job.data;
  let dlqJobId: string | null = null;

  try {
    const dlqJob = await emailDlqQueue.add(
      "replay",
      { template, to, name, url },
      { jobId: `dlq-${job.id}` },
    );
    dlqJobId = dlqJob.id ?? null;
  } catch (enqueueError) {
    console.error(
      "[email-worker] CRITICAL: failed to enqueue DLQ job",
      enqueueError,
    );
  }

  try {
    await createDlqEntry({
      deliveryId: job.id ?? "",
      originalJobId: job.id ?? "",
      dlqJobId: dlqJobId ?? `dlq-${job.id}`,
      template,
      recipient: to,
      payloadSummary: {
        template,
        recipient: recipientMasked(to),
        attemptsMade,
      },
      errorMessage: error.message,
      errorStack: error.stack,
      attemptsMade,
    });
    await markEmailDeliveryDeadLettered({
      jobId: job.id!,
      lastError: error.message,
    });
  } catch (dbError) {
    console.error(
      "[email-worker] CRITICAL: failed to persist DLQ entry; DLQ job retained in Redis",
      dbError,
    );
  }
}

const worker = new Worker(
  "email-queue",
  async (job) => {
    const payload = job.data as EmailJobPayload;
    const currentAttempt = job.attemptsMade + 1;
    const isFinal = currentAttempt >= MAX_ATTEMPTS;

    try {
      await markEmailDeliveryAttempt({
        jobId: job.id!,
        attemptsMade: currentAttempt,
        status: "retrying",
      });
    } catch {
      // Delivery row missing (producer enqueued but the audit insert failed).
      // Attempt history is best-effort here; email processing continues.
    }

    const renderer = renderers[payload.template];
    if (!renderer) {
      throw new Error(`Unknown email template: ${payload.template}`);
    }

    const { subject, html, text } = renderer({
      name: payload.name ?? "",
      url: payload.url ?? "",
    });

    const result = await sendBrevoEmail({
      to: { email: payload.to, name: payload.name },
      subject,
      htmlContent: html,
      textContent: text,
    });

    if (!result.success) {
      const error = new Error(result.error ?? "Brevo API error");
      try {
        await markEmailDeliveryAttempt({
          jobId: job.id!,
          attemptsMade: currentAttempt,
          status: "retrying",
          lastError: error.message,
        });
      } catch {
        // row insert raced; continue
      }
      logJob(job.id, payload.template, "retrying");
      if (isFinal) {
        await moveToDlq(job, error, currentAttempt);
        logJob(job.id, payload.template, "dead_lettered");
        return;
      }
      throw error;
    }

    await markEmailDeliverySent({
      jobId: job.id!,
      providerMessageId: result.messageId ?? null,
    });
    logJob(job.id, payload.template, "sent");
  },
  { connection: queueRedis },
);

worker.on("completed", (job) => {
  logJob(job.id, (job.data as EmailJobPayload)?.template ?? "unknown", "completed");
});

worker.on("failed", (job, error) => {
  console.error(
    `[email-worker] job=${job?.id} template=${(job?.data as EmailJobPayload)?.template ?? "unknown"} status=failed error=${error.message}`,
  );
});

worker.on("error", (error) => {
  console.error("[email-worker] worker error:", error);
});

const inventoryWorker = new Worker(
  "inventory-expiry-queue",
  async () => {
    await expireExpiredHolds(new Date());
  },
  { connection: queueRedis },
);

void inventoryExpiryQueue.upsertJobScheduler(
  "inventory-expiry-sweep",
  { every: 60000 },
  { name: "sweep", data: {} },
);

const paymentWorker = new Worker<PaymentJobPayload>(
  "payment-queue",
  async (job) => {
    if (job.name === "reconcile") {
      await reconcileStuckOrders({ limit: 100 });
      return;
    }
    await processPaymentJob(job);
  },
  { connection: queueRedis },
);

void paymentQueue.upsertJobScheduler(
  "reconcile-sweep",
  { every: 300000 },
  { name: "reconcile", data: {} },
);

const notificationWorker = new Worker(
  "notification-queue",
  async (job) => {
    if (job.name !== "order-confirmation") {
      throw new Error(`Unknown notification job: ${job.name}`);
    }
    await processOrderNotificationJob(job);
  },
  { connection: queueRedis },
);

let shuttingDown = false;
async function shutdown(signal: string) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`[worker] received ${signal}, shutting down`);
  try {
    await worker.close();
    await inventoryWorker.close();
    await paymentWorker.close();
    await notificationWorker.close();
  } catch (error) {
    console.error("[worker] error closing worker:", error);
  }
  try {
    await queueRedis.quit();
  } catch (error) {
    console.error("[email-worker] error closing queue redis:", error);
  }
  try {
    await pgClient.end();
  } catch (error) {
    console.error("[email-worker] error closing pg client:", error);
  }
  console.log("[worker] shutdown complete");
  process.exit(0);
}

process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));

console.log("[worker] started");
