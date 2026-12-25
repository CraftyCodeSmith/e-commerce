import { describe, expect, it, vi } from "vitest";
import { SmtpEmailAdapter } from "./smtp-email.adapter";
import { NotificationDeliveryError } from "../ports/notification-channel.port";

const message = {
  channel: "EMAIL" as const,
  recipient: "customer@example.com",
  template: "order-confirmation",
  subject: "Order confirmed",
  html: "<p>hi</p>",
  text: "hi",
};

it("maps a successful Brevo response to a message id", async () => {
  const send = vi.fn().mockResolvedValue({ success: true, messageId: "brevo-1" });
  await expect(new SmtpEmailAdapter(send).send(message)).resolves.toEqual({ messageId: "brevo-1" });
  expect(send).toHaveBeenCalledWith({
    to: { email: "customer@example.com" },
    subject: "Order confirmed",
    htmlContent: "<p>hi</p>",
    textContent: "hi",
  });
});

it("throws a retryable error when Brevo rejects", async () => {
  const send = vi.fn().mockResolvedValue({ success: false, error: "boom" });
  const promise = new SmtpEmailAdapter(send).send(message);
  await expect(promise).rejects.toBeInstanceOf(NotificationDeliveryError);
  await expect(promise).rejects.toMatchObject({ transient: true });
});
