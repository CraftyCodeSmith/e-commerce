import { describe, expect, it, vi, beforeEach } from "vitest";
import { type Job } from "bullmq";
import { createOrderNotificationProcessor } from "./order-notification.processor";
import { orders, orderItems } from "@/db/schema";
import { user } from "@/db/auth-schema";
import { formatMinor, renderOrderConfirmation } from "./templates";

const { mSelect } = vi.hoisted(() => ({
  mSelect: vi.fn(),
}));

vi.mock("@/db/client", () => ({
  db: { select: mSelect },
}));

const orderId = "order-1";
const userId = "user-1";
const order = {
  id: orderId,
  userId,
  status: "PAID",
  currency: "INR",
  subtotalMinor: 1000,
  taxMinor: 100,
  totalMinor: 1100,
  snapshot: {},
  createdAt: new Date(),
};
const dbUser = { id: userId, email: "customer@example.com", name: "Ada" };
const items = [
  { id: "item-1", orderId, productId: "p-1", skuId: "SKU-001", qty: 2, unitPriceMinor: 500, taxBps: 100, taxMinor: 50 },
];

let orderRows: any[] = [];
let userRows: any[] = [];
let itemRows: any[] = [];

beforeEach(() => {
  vi.clearAllMocks();
  orderRows = [order];
  userRows = [dbUser];
  itemRows = items;
  mSelect.mockImplementation(() => ({
    from: vi.fn((table: any) => {
      let rows: any[] = [];
      if (table === orders) rows = orderRows;
      else if (table === user) rows = userRows;
      else if (table === orderItems) rows = itemRows;
      return {
        where: vi.fn().mockReturnValue({
          limit: vi.fn().mockResolvedValue(rows),
          then: (resolve: (v: any[]) => void) => resolve(rows),
        }),
      };
    }),
  }));
});

const newFakeLogRepo = () => ({
  claimNotificationLog: vi.fn().mockResolvedValue("PROCEED"),
  finishNotificationLog: vi.fn().mockResolvedValue(undefined),
  recordNotificationFailure: vi.fn().mockResolvedValue(undefined),
});

const fakeEnsureInvoicePdf = async () => ({
  invoice: {
    id: "inv-1",
    invoiceNumber: "INV-order-1",
    orderId,
    status: "ISSUED",
    totalsJson: {},
    pdfS3Key: "invoices/order-1.pdf",
    issuedAt: new Date(),
  },
  pdfUrl: "https://s3/presigned",
});

const baseDeps = () => ({
  adapter: { send: vi.fn().mockResolvedValue({ messageId: "m1" }) },
  ensureInvoicePdf: fakeEnsureInvoicePdf,
  ...newFakeLogRepo(),
});

describe("templates", () => {
  it("formatMinor formats minor units as currency", () => {
    expect(formatMinor(123400, "INR")).toMatch(/^INR\s1,234\.00$/);
    expect(formatMinor(1100, "INR")).toMatch(/^INR\s11\.00$/);
  });

  it("renderOrderConfirmation includes invoice URL, short id, and total", () => {
    const out = renderOrderConfirmation({ order, items, invoiceUrl: "https://s3/inv.pdf" });
    expect(out.text).toContain("https://s3/inv.pdf");
    expect(out.text).toContain(orderId.slice(0, 8));
    expect(out.text).toMatch(/INR\s11\.00/);
    expect(out.html).toContain("https://s3/inv.pdf");
  });

  it("renderOrderConfirmation escapes interpolated values in HTML", () => {
    const hostile = { ...order, id: "<script>alert(1)</script>" };
    const out = renderOrderConfirmation({ order: hostile, items, invoiceUrl: "https://s3/inv.pdf" });
    expect(out.html).not.toContain("<script>");
    expect(out.html).toContain("&lt;script&gt;");
    expect(out.subject).toContain("&lt;script&gt;");
  });
});

describe("createOrderNotificationProcessor", () => {
  it("sends once and writes SENT with attempts=1", async () => {
    const deps = baseDeps();
    const process = createOrderNotificationProcessor(deps);
    await process({ attemptsMade: 0, data: { orderId } } as Job);
    expect(deps.adapter.send).toHaveBeenCalledWith(
      expect.objectContaining({
        channel: "EMAIL",
        recipient: "customer@example.com",
        template: "order-confirmation",
      }),
    );
    expect(deps.finishNotificationLog).toHaveBeenCalledWith(
      expect.objectContaining({ status: "SENT", attempts: 1, lastError: null }),
    );
  });

  it("retries a transient failure and then sends", async () => {
    const adapter = {
      send: vi.fn().mockRejectedValueOnce(new Error("boom")).mockResolvedValueOnce({ messageId: "m2" }),
    };
    const deps = { adapter, ensureInvoicePdf: fakeEnsureInvoicePdf, ...newFakeLogRepo() };
    const process = createOrderNotificationProcessor(deps);
    await expect(process({ attemptsMade: 0, data: { orderId } } as Job)).rejects.toThrow("boom");
    expect(deps.recordNotificationFailure).toHaveBeenCalledWith(
      expect.objectContaining({ attempts: 1, error: "boom" }),
    );
    await process({ attemptsMade: 1, data: { orderId } } as Job);
    expect(deps.adapter.send).toHaveBeenCalledTimes(2);
    expect(deps.finishNotificationLog).toHaveBeenCalledWith(
      expect.objectContaining({ status: "SENT", attempts: 2 }),
    );
  });

  it("marks FAILED after three attempts", async () => {
    const adapter = { send: vi.fn().mockRejectedValue(new Error("persistent")) };
    const deps = { adapter, ensureInvoicePdf: fakeEnsureInvoicePdf, ...newFakeLogRepo() };
    const process = createOrderNotificationProcessor(deps);
    await expect(process({ attemptsMade: 0, data: { orderId } } as Job)).rejects.toThrow();
    await expect(process({ attemptsMade: 1, data: { orderId } } as Job)).rejects.toThrow();
    await expect(process({ attemptsMade: 2, data: { orderId } } as Job)).rejects.toThrow("persistent");
    expect(deps.adapter.send).toHaveBeenCalledTimes(3);
    expect(deps.finishNotificationLog).toHaveBeenCalledWith(
      expect.objectContaining({ status: "FAILED", attempts: 3, lastError: "persistent" }),
    );
  });

  it("skips send when the log is already SENT", async () => {
    const deps = baseDeps();
    deps.claimNotificationLog.mockResolvedValue("SENT");
    const process = createOrderNotificationProcessor(deps);
    await process({ attemptsMade: 0, data: { orderId } } as Job);
    expect(deps.adapter.send).not.toHaveBeenCalled();
    expect(deps.finishNotificationLog).not.toHaveBeenCalled();
  });

  it("does not send when invoice/presign fails and records the failure", async () => {
    const deps = baseDeps();
    deps.ensureInvoicePdf = async () => {
      throw new Error("presign failed");
    };
    const process = createOrderNotificationProcessor(deps);
    await expect(process({ attemptsMade: 0, data: { orderId } } as Job)).rejects.toThrow("presign failed");
    expect(deps.adapter.send).not.toHaveBeenCalled();
    expect(deps.recordNotificationFailure).toHaveBeenCalledWith(
      expect.objectContaining({ attempts: 1, error: "presign failed" }),
    );
    expect(deps.finishNotificationLog).not.toHaveBeenCalled();
  });

  it("writes FAILED and does not retry when the order is missing", async () => {
    const deps = baseDeps();
    orderRows = [];
    const process = createOrderNotificationProcessor(deps);
    await process({ attemptsMade: 0, data: { orderId } } as Job);
    expect(deps.adapter.send).not.toHaveBeenCalled();
    expect(deps.finishNotificationLog).toHaveBeenCalledWith(
      expect.objectContaining({ status: "FAILED", attempts: 1 }),
    );
  });
});
