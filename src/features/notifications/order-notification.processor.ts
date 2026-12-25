import { type Job } from "bullmq";
import { db } from "@/db/client";
import { orders, orderItems } from "@/db/schema";
import { eq } from "drizzle-orm";
import { user } from "@/db/auth-schema";
import type { Invoice, Order } from "@/db/schema";
import {
  claimNotificationLog,
  finishNotificationLog,
  notificationIdFor,
  recordNotificationFailure,
} from "./notification-logs";
import { NotificationChannelPort } from "./ports/notification-channel.port";
import { SmtpEmailAdapter } from "./adapters/smtp-email.adapter";
import { ensureInvoicePdf } from "./invoice.service";
import { renderOrderConfirmation } from "./templates";

export type OrderNotificationJobPayload = { orderId: string; correlationId?: string };

export type OrderNotificationDeps = {
  adapter: NotificationChannelPort;
  ensureInvoicePdf: (orderId: string) => Promise<{ invoice: Invoice; pdfUrl: string }>;
  claimNotificationLog: typeof claimNotificationLog;
  finishNotificationLog: typeof finishNotificationLog;
  recordNotificationFailure: typeof recordNotificationFailure;
};

async function loadOrderAndUser(orderId: string) {
  const [orderRow] = await db
    .select()
    .from(orders)
    .where(eq(orders.id, orderId))
    .limit(1);
  if (!orderRow) return null;
  const [userRow] = await db
    .select()
    .from(user)
    .where(eq(user.id, orderRow.userId))
    .limit(1);
  const itemRows = await db.select().from(orderItems).where(eq(orderItems.orderId, orderId));
  return { order: orderRow, user: userRow, items: itemRows };
}

export function createOrderNotificationProcessor(deps: OrderNotificationDeps) {
  return async (job: Job<OrderNotificationJobPayload>): Promise<void> => {
    const { orderId } = job.data;
    const attempt = job.attemptsMade + 1;
    const notificationId = notificationIdFor(orderId, "EMAIL", "order-confirmation");

    const loaded = await loadOrderAndUser(orderId);
    if (!loaded?.order || !loaded.user?.email) {
      await deps.finishNotificationLog({
        notificationId,
        status: "FAILED",
        attempts: attempt,
        lastError: loaded?.order ? "user email not found" : "order not found",
      });
      return;
    }

    const claim = await deps.claimNotificationLog({
      notificationId,
      channel: "EMAIL",
      recipient: loaded.user.email,
      template: "order-confirmation",
      attempt,
    });
    if (claim === "SENT") {
      return;
    }

    try {
      const { pdfUrl } = await deps.ensureInvoicePdf(orderId);
      const { subject, html, text } = renderOrderConfirmation({
        order: loaded.order,
        items: loaded.items,
        invoiceUrl: pdfUrl,
      });
      await deps.adapter.send({
        channel: "EMAIL",
        recipient: loaded.user.email,
        template: "order-confirmation",
        subject,
        html,
        text,
        correlationId: job.data.correlationId,
      });
      await deps.finishNotificationLog({
        notificationId,
        status: "SENT",
        attempts: attempt,
        lastError: null,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (attempt >= 3) {
        await deps.finishNotificationLog({
          notificationId,
          status: "FAILED",
          attempts: attempt,
          lastError: message,
        });
        throw error;
      }
      await deps.recordNotificationFailure({
        notificationId,
        attempts: attempt,
        error: message,
      });
      throw error;
    }
  };
}

export const processOrderNotificationJob = createOrderNotificationProcessor({
  adapter: new SmtpEmailAdapter(),
  ensureInvoicePdf,
  claimNotificationLog,
  finishNotificationLog,
  recordNotificationFailure,
});
