import { describe, expect, it, vi, beforeEach } from "vitest";
import { renderInvoicePdf, ensureInvoicePdf } from "./invoice.service";
import { invoices, orders, orderItems } from "@/db/schema";

const { mSend, mGetSignedUrl, mSelect, mInsert } = vi.hoisted(() => ({
  mSend: vi.fn().mockResolvedValue({}),
  mGetSignedUrl: vi.fn().mockImplementation(
    (_client: unknown, command: { input: { Key: string } }, options: { expiresIn: number }) =>
      Promise.resolve(`https://presigned.url/${command.input.Key}`),
  ),
  mSelect: vi.fn(),
  mInsert: vi.fn().mockReturnValue({ values: vi.fn().mockResolvedValue(undefined) }),
}));

vi.mock("@/db/client", () => ({
  db: { select: mSelect, insert: mInsert, update: vi.fn() },
}));
vi.mock("@aws-sdk/client-s3", () => ({
  S3Client: vi.fn().mockImplementation(function (this: any) {
    this.send = mSend;
  }),
  PutObjectCommand: class PutObjectCommand {
    constructor(public input: { Bucket?: string; Key?: string; Body?: unknown }) {}
  },
  GetObjectCommand: class GetObjectCommand {
    constructor(public input: { Bucket?: string; Key?: string }) {}
  },
}));
vi.mock("@aws-sdk/s3-request-presigner", () => ({
  getSignedUrl: mGetSignedUrl,
}));

const orderId = "order-1";
const order = {
  id: orderId,
  userId: "user-1",
  status: "PAID",
  currency: "INR",
  subtotalMinor: 1000,
  taxMinor: 100,
  totalMinor: 1100,
  snapshot: {},
  createdAt: new Date(),
};
const items = [
  {
    id: "item-1",
    orderId,
    productId: "p-1",
    skuId: "SKU-001",
    qty: 2,
    unitPriceMinor: 500,
    taxBps: 100,
    taxMinor: 50,
  },
];

let invoiceRows: any[] = [];
let orderRows: any[] = [];
let itemRows: any[] = [];

beforeEach(() => {
  vi.clearAllMocks();
  invoiceRows = [];
  orderRows = [];
  itemRows = [];
  mSelect.mockImplementation(() => ({
    from: vi.fn((table: any) => {
      let rows: any[] = [];
      if (table === invoices) rows = invoiceRows;
      else if (table === orders) rows = orderRows;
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

describe("ensureInvoicePdf", () => {
  it("generates, uploads, and presigns a new invoice", async () => {
    invoiceRows = [];
    orderRows = [order];
    itemRows = items;

    const result = await ensureInvoicePdf(orderId);

    const sendCall = mSend.mock.calls[0];
    expect(sendCall).toBeDefined();
    const command = sendCall[0];
    expect(command.input.Key).toBe(`invoices/${orderId}.pdf`);
    expect(Buffer.isBuffer(command.input.Body)).toBe(true);
    expect(result.pdfUrl).toContain(`invoices/${orderId}.pdf`);
    expect(result.invoice.pdfS3Key).toBe(`invoices/${orderId}.pdf`);
    expect(result.invoice.status).toBe("ISSUED");
    expect(result.invoice.invoiceNumber).toBe(`INV-${orderId}`);
  });

  it("reuses an existing invoice and does not re-upload", async () => {
    const existing = {
      id: "inv-1",
      invoiceNumber: "INV-order-1",
      orderId,
      status: "ISSUED",
      totalsJson: {},
      pdfS3Key: "invoices/order-1.pdf",
      issuedAt: new Date(),
    };
    invoiceRows = [existing];

    const result = await ensureInvoicePdf(orderId);

    expect(mSend).not.toHaveBeenCalled();
    expect(result.pdfUrl).toContain("invoices/order-1.pdf");
    expect(result.invoice.pdfS3Key).toBe("invoices/order-1.pdf");
  });
});

describe("renderInvoicePdf", () => {
  it("returns a Buffer starting with %PDF and larger than 1000 bytes", async () => {
    const buf = await renderInvoicePdf({
      invoiceNumber: "INV-1",
      order,
      items,
      recipientName: "Ada",
    });
    expect(Buffer.isBuffer(buf)).toBe(true);
    expect(buf.toString("ascii", 0, 4)).toBe("%PDF");
    expect(buf.length).toBeGreaterThan(1000);
  });
});

describe("presignInvoiceGetUrl", () => {
  it("passes expiresIn 3600 by default and explicitly", async () => {
    const { presignInvoiceGetUrl } = await import("./s3");

    await presignInvoiceGetUrl("invoices/order-1.pdf", 3600);
    expect(mGetSignedUrl).toHaveBeenLastCalledWith(
      expect.anything(),
      expect.objectContaining({ input: { Key: "invoices/order-1.pdf" } }),
      { expiresIn: 3600 },
    );

    mGetSignedUrl.mockClear();
    await presignInvoiceGetUrl("invoices/order-2.pdf");
    expect(mGetSignedUrl).toHaveBeenLastCalledWith(
      expect.anything(),
      expect.anything(),
      { expiresIn: 3600 },
    );
  });
});
