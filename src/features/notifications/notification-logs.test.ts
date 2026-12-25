import { describe, expect, it } from "vitest";
import { db } from "@/db/client";
import { notificationLogs } from "@/db/schema";
import { eq } from "drizzle-orm";
import { notificationIdFor } from "./notification-logs";

it("is deterministic per order/channel/template and distinct across them", () => {
  const a = notificationIdFor("order-1", "EMAIL", "order-confirmation");
  expect(a).toBe(notificationIdFor("order-1", "EMAIL", "order-confirmation"));
  expect(a).not.toBe(notificationIdFor("order-2", "EMAIL", "order-confirmation"));
  expect(a).not.toBe(notificationIdFor("order-1", "SMS", "order-confirmation"));
  expect(a).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
});

const integration = process.env.TEST_DATABASE_URL ? describe : describe.skip;

integration("notification-logs (requires TEST_DATABASE_URL)", () => {
  it("claimNotificationLog inserts QUEUED with attempts=1 when no row exists", async () => {
    const { claimNotificationLog } = await import("./notification-logs");
    const notificationId = notificationIdFor(
      "order-db-1",
      "EMAIL",
      "order-confirmation",
    );
    const result = await claimNotificationLog({
      notificationId,
      channel: "EMAIL",
      recipient: "customer@example.com",
      template: "order-confirmation",
      attempt: 1,
    });
    expect(result).toBe("PROCEED");

    const rows = await db
      .select()
      .from(notificationLogs)
      .where(eq(notificationLogs.id, notificationId));
    expect(rows[0].status).toBe("QUEUED");
    expect(rows[0].attempts).toBe(1);
    expect(rows[0].recipient).toBe("customer@example.com");
  });

  it("claimNotificationLog returns SENT for an existing SENT row", async () => {
    const { claimNotificationLog } = await import("./notification-logs");
    const notificationId = notificationIdFor(
      "order-db-2",
      "EMAIL",
      "order-confirmation",
    );
    await db.insert(notificationLogs).values({
      id: notificationId,
      channel: "EMAIL",
      recipient: "customer@example.com",
      template: "order-confirmation",
      status: "SENT",
      attempts: 2,
    });

    const result = await claimNotificationLog({
      notificationId,
      channel: "EMAIL",
      recipient: "customer@example.com",
      template: "order-confirmation",
      attempt: 9,
    });
    expect(result).toBe("SENT");

    const rows = await db
      .select()
      .from(notificationLogs)
      .where(eq(notificationLogs.id, notificationId));
    expect(rows[0].attempts).toBe(2);
  });

  it("finishNotificationLog writes SENT/FAILED and last_error", async () => {
    const { finishNotificationLog } = await import("./notification-logs");
    const notificationId = notificationIdFor(
      "order-db-3",
      "EMAIL",
      "order-confirmation",
    );
    await db.insert(notificationLogs).values({
      id: notificationId,
      channel: "EMAIL",
      recipient: "customer@example.com",
      template: "order-confirmation",
      status: "QUEUED",
      attempts: 0,
    });

    await finishNotificationLog({
      notificationId,
      status: "FAILED",
      attempts: 3,
      lastError: "boom",
    });

    const rows = await db
      .select()
      .from(notificationLogs)
      .where(eq(notificationLogs.id, notificationId));
    expect(rows[0].status).toBe("FAILED");
    expect(rows[0].attempts).toBe(3);
    expect(rows[0].lastError).toBe("boom");
  });
});
