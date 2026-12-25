export type NotificationChannel = "EMAIL" | "SMS" | "WHATSAPP";

export interface NotificationMessage {
  channel: NotificationChannel;
  recipient: string;
  template: string;
  subject: string;
  html: string;
  text: string;
  correlationId?: string;
}

export interface NotificationResult {
  messageId?: string;
}

export interface NotificationChannelPort {
  send(message: NotificationMessage): Promise<NotificationResult>;
}

export class NotificationDeliveryError extends Error {
  readonly transient: boolean;

  constructor(message: string, options?: { transient?: boolean }) {
    super(message);
    this.transient = options?.transient ?? false;
    this.name = "NotificationDeliveryError";
  }
}
