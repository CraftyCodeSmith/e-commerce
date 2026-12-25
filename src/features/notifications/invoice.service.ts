import { db } from "@/db/client";
import { invoices, orders, orderItems } from "@/db/schema";
import { eq } from "drizzle-orm";
import type { Invoice, Order, OrderItem } from "@/db/schema";
import PDFDocument from "pdfkit";
import { uploadInvoicePdf, presignInvoiceGetUrl } from "./s3";

export async function renderInvoicePdf(params: {
  invoiceNumber: string;
  order: Order;
  items: OrderItem[];
  recipientName?: string;
}): Promise<Buffer> {
  const doc = new PDFDocument();
  const chunks: Buffer[] = [];
  doc.on("data", (chunk: Buffer) => chunks.push(chunk));

  const { invoiceNumber, order, items, recipientName } = params;

  doc.fontSize(22).text("INVOICE", { align: "center" });
  doc.fontSize(12);
  doc.text(`Invoice number: ${invoiceNumber}`);
  doc.text(`Order: ${order.id}`);
  doc.text(`Issued: ${new Date().toISOString()}`);
  if (recipientName) {
    doc.text(`Customer: ${recipientName}`);
  }
  doc.moveDown();
  doc.text("Line items", { underline: true });
  for (const item of items) {
    const lineTotal = Number(item.unitPriceMinor) * item.qty;
    doc.text(
      `${item.skuId} x ${item.qty} @ ${item.unitPriceMinor} = ${lineTotal}`,
    );
  }
  doc.moveDown();
  doc.text(`Subtotal: ${order.subtotalMinor}`);
  doc.text(`Tax: ${order.taxMinor}`);
  doc.text(`Total: ${order.totalMinor} ${order.currency}`);

  doc.end();
  return new Promise((resolve) => {
    doc.on("end", () => resolve(Buffer.concat(chunks)));
  });
}

function totalsFor(order: Order, items: OrderItem[]) {
  return {
    subtotalMinor: order.subtotalMinor,
    taxMinor: order.taxMinor,
    totalMinor: order.totalMinor,
    currency: order.currency,
    items: items.map((item) => ({
      skuId: item.skuId,
      qty: item.qty,
      unitPriceMinor: item.unitPriceMinor,
    })),
  };
}

export async function ensureInvoicePdf(
  orderId: string,
): Promise<{ invoice: Invoice; pdfUrl: string }> {
  const key = `invoices/${orderId}.pdf`;

  const [existing] = await db
    .select()
    .from(invoices)
    .where(eq(invoices.orderId, orderId))
    .limit(1);
  if (existing) {
    return { invoice: existing, pdfUrl: await presignInvoiceGetUrl(key) };
  }

  const [orderRow] = await db
    .select()
    .from(orders)
    .where(eq(orders.id, orderId))
    .limit(1);
  if (!orderRow) {
    throw new Error(`Order ${orderId} not found`);
  }
  const itemRows = await db
    .select()
    .from(orderItems)
    .where(eq(orderItems.orderId, orderId));

  const pdf = await renderInvoicePdf({
    invoiceNumber: `INV-${orderId}`,
    order: orderRow,
    items: itemRows,
  });

  await uploadInvoicePdf(key, pdf);

  const totalsJson = totalsFor(orderRow, itemRows);
  const insertValues = {
    invoiceNumber: `INV-${orderId}`,
    orderId,
    status: "ISSUED",
    totalsJson,
    pdfS3Key: key,
  };
  try {
    const [inserted] = await db
      .insert(invoices)
      .values(insertValues)
      .returning();
    if (!inserted) {
      throw new Error(`Invoice insert failed for order ${orderId}`);
    }
    return { invoice: inserted as unknown as Invoice, pdfUrl: await presignInvoiceGetUrl(key) };
  } catch {
    const [recovered] = await db
      .select()
      .from(invoices)
      .where(eq(invoices.orderId, orderId))
      .limit(1);
    if (!recovered) {
      throw new Error(`Invoice insert failed for order ${orderId}`);
    }
    return { invoice: recovered, pdfUrl: await presignInvoiceGetUrl(recovered.pdfS3Key) };
  }
}
