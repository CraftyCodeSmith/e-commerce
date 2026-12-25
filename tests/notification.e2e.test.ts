import { describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";

const gated = Boolean(process.env.TEST_DATABASE_URL && process.env.TEST_REDIS_URL);
const describeGated = gated ? describe : describe.skip;

describeGated("notification e2e", () => {
  it("enqueues on settled PAID order and processes to SENT", async () => {
    const { db } = await import("@/db/client");
    const { notificationLogs, orders, payments } = await import("@/db/schema");
    const authSchema = await import("@/db/auth-schema");
    const { settlePayment } = await import("@/features/payments/settlement-service");
    const { notificationQueue } = await import("@/lib/queue");
    const { createOrderNotificationProcessor } = await import(
      "@/features/notifications/order-notification.processor"
    );
    const { notificationIdFor, claimNotificationLog, finishNotificationLog, recordNotificationFailure } = await import(
      "@/features/notifications/notification-logs"
    );

    const orderId = "order-e2e-1";
    const userId = "user-e2e-1";

    await db.insert(authSchema.user).values({
      id: userId,
      email: "customer@example.com",
      name: "E2E Customer",
    });
    await db.insert(orders).values({
      id: orderId,
      userId,
      status: "PAID",
      currency: "INR",
      subtotalMinor: 1000,
      taxMinor: 100,
      totalMinor: 1100,
      snapshot: {},
    });
    await db.insert(payments).values({
      id: "pay-e2e-1",
      orderId,
      provider: "test",
      providerIntentId: "pi_e2e_1",
      status: "CAPTURED",
      amountMinor: 1100,
      refundedMinor: 0,
    });

    await settlePayment({
      providerEventId: "evt_e2e_1",
      eventType: "payment.captured",
      providerPaymentId: "pi_e2e_1",
      orderId,
      amountMinor: 1100,
      currency: "INR",
    });

    const job = await notificationQueue.getJob(`order-notification-${orderId}`);
    expect(job).toBeDefined();

    const adapter = { send: vi.fn().mockResolvedValue({ messageId: "e2e-1" }) };
    const process = createOrderNotificationProcessor({
      adapter,
      ensureInvoicePdf: async () => ({
        invoice: {
          id: "inv-e2e",
          invoiceNumber: "INV-e2e-1",
          orderId,
          status: "ISSUED",
          totalsJson: {},
          pdfS3Key: "invoices/order-e2e-1.pdf",
          issuedAt: new Date(),
        },
        pdfUrl: "https://s3/e2e.pdf",
      }),
      claimNotificationLog,
      finishNotificationLog,
      recordNotificationFailure,
    });
    await process(job!);

    const rows = await db
      .select()
      .from(notificationLogs)
      .where(
        eq(
          notificationLogs.id,
          notificationIdFor(orderId, "EMAIL", "order-confirmation"),
        ),
      );
    expect(rows[0].status).toBe("SENT");
    expect(rows[0].attempts).toBe(1);
    expect(adapter.send).toHaveBeenCalledTimes(1);
  });
});
