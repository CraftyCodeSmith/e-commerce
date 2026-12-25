import type { Order, OrderItem } from "@/db/schema";

export function formatMinor(amountMinor: number, currency: string): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency,
    currencyDisplay: "code",
  }).format(amountMinor / 100);
}

function escape(value: unknown): string {
  const str = String(value ?? "");
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function renderOrderConfirmation(params: {
  order: Order;
  items: OrderItem[];
  invoiceUrl: string;
}): { subject: string; html: string; text: string } {
  const { order, items, invoiceUrl } = params;
  const total = formatMinor(Number(order.totalMinor), order.currency);
  const shortId = String(order.id).slice(0, 8);

  const subject = `Order Confirmation - ${escape(order.id)}`;
  const text = [
    "Order Confirmation",
    `Order ID: ${shortId}`,
    `Total: ${total}`,
    `Invoice: ${invoiceUrl}`,
  ].join("\n");

  const itemRows = items
    .map(
      (item) =>
        `<tr><td>${escape(item.skuId)}</td><td>${item.qty}</td><td>${escape(formatMinor(Number(item.unitPriceMinor), order.currency))}</td><td>${escape(formatMinor(Number(item.unitPriceMinor) * item.qty, order.currency))}</td></tr>`,
    )
    .join("");

  const html = `<!DOCTYPE html><html><body><h1>Order Confirmation</h1><p>Order ID: ${escape(shortId)}</p><p>Total: ${escape(total)}</p><p>Download your invoice: <a href="${escape(invoiceUrl)}">${escape(invoiceUrl)}</a></p><table border="1"><thead><tr><th>SKU</th><th>Qty</th><th>Unit</th><th>Total</th></tr></thead><tbody>${itemRows}</tbody></table></body></html>`;

  return { subject, html, text };
}
