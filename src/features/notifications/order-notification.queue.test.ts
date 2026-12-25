import { describe, expect, it, vi } from "vitest";
import { enqueueOrderNotification } from "./order-notification.queue";

const { add } = vi.hoisted(() => ({
  add: vi.fn().mockResolvedValue({ id: "order-notification-order-1" }),
}));

vi.mock("@/lib/queue", () => ({
  notificationQueue: { add },
}));

describe("enqueueOrderNotification", () => {
  it("uses a deterministic job id and order-only payload", async () => {
    await enqueueOrderNotification("order-1");
    expect(add).toHaveBeenCalledWith(
      "order-confirmation",
      { orderId: "order-1" },
      { jobId: "order-notification-order-1" },
    );
  });
});
