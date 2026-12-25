import { v5 as uuidv5 } from "uuid";
import type { NotificationChannel } from "../ports/notification-channel.port";
import { db } from "@/db/client";
import { notificationLogs } from "@/db/schema";
import { eq } from "drizzle-orm";

export const NOTIFICATION_NAMESPACE = "6f1c2f0e-5c6e-4a7b-8c9d-0e1f2a3b4c5d";

export function notificationIdFor(
  orderId: string,
  channel: NotificationChannel,
  template: string,
): string {
  return uuidv5(`${orderId}:${channel}:${template}`, NOTIFICATION_NAMESPACE);
}

export async function claimNotificationLog(input: {
  notificationId: string;
  channel: NotificationChannel;
  recipient: string;
  template: string;
  attempt: number;
}): Promise<"PROCEED" | "SENT"> {
  const existing = await db
    .select()
    .from(notificationLogs)
    .where(eq(notificationLogs.id, input.notificationId))
    .limit(1);
  if (existing[0]?.status === "SENT") {
    return "SENT";
  }

  await db
    .insert(notificationLogs)
    .values({
      id: input.notificationId,
      channel: input.channel,
      recipient: input.recipient,
      template: input.template,
      status: "QUEUED",
      attempts: input.attempt,
    })
    .onConflictDoUpdate({
      target: notificationLogs.id,
      set: {
        status: "QUEUED",
        attempts: input.attempt,
        updatedAt: new Date(),
      },
    });

  return "PROCEED";
}

export async function finishNotificationLog(input: {
  notificationId: string;
  status: "SENT" | "FAILED";
  attempts: number;
  lastError?: string | null;
}): Promise<void> {
  await db
    .update(notificationLogs)
    .set({
      status: input.status,
      attempts: input.attempts,
      lastError: input.lastError ?? null,
      updatedAt: new Date(),
    })
    .where(eq(notificationLogs.id, input.notificationId));
}

export async function recordNotificationFailure(input: {
  notificationId: string;
  attempts: number;
  error: string;
}): Promise<void> {
  await db
    .update(notificationLogs)
    .set({
      attempts: input.attempts,
      lastError: input.error,
      updatedAt: new Date(),
    })
    .where(eq(notificationLogs.id, input.notificationId));
}
