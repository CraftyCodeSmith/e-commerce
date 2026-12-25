import { notificationQueue } from "@/lib/queue";

export async function enqueueOrderNotification(
  orderId: string,
  correlationId?: string,
): Promise<void> {
  await notificationQueue.add(
    "order-confirmation",
    { orderId, correlationId },
    { jobId: `order-notification-${orderId}` },
  );
}
