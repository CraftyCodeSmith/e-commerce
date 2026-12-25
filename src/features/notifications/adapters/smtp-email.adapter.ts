import { sendBrevoEmail, type BrevoResponse, type SendEmailOptions } from "@/lib/brevo";
import {
  NotificationChannel,
  NotificationChannelPort,
  NotificationDeliveryError,
  NotificationMessage,
  NotificationResult,
} from "../ports/notification-channel.port";

export type BrevoSender = (options: SendEmailOptions) => Promise<BrevoResponse>;

export class SmtpEmailAdapter implements NotificationChannelPort {
  constructor(private readonly brevo: BrevoSender = sendBrevoEmail) {}

  async send(message: NotificationMessage): Promise<NotificationResult> {
    if (message.channel !== "EMAIL") {
      throw new NotificationDeliveryError(
        `Unsupported notification channel: ${message.channel}`,
        { transient: false },
      );
    }

    const result: BrevoResponse = await this.brevo({
      to: { email: message.recipient },
      subject: message.subject,
      htmlContent: message.html,
      textContent: message.text,
    });

    if (!result.success) {
      throw new NotificationDeliveryError(
        result.error ?? "Email delivery failed",
        { transient: true },
      );
    }

    return { messageId: result.messageId };
  }
}
