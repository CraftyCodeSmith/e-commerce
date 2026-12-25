import { notificationQueue } from "@/lib/queue";

export async function enqueueOrderNotification(orderId: string): Promise<void> {
  await notificationQueue.add(
    "order-confirmation",
    { orderId },
    { jobId: `order-notification-${orderId}` },
  );
}
