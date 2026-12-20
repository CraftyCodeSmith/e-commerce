import { db } from "@/db/client";
import { eq } from "drizzle-orm";
import { emailDeliveries, emailDlqEntries } from "@/db/email-queue-schema";
import { createHash } from "crypto";

export function recipientHash(email: string): string {
  return createHash("sha256").update(email.toLowerCase()).digest("hex");
}

export function recipientMasked(email: string): string {
  const [local, domain] = email.split("@");
  if (!local || !domain) return email;
  return `${local.charAt(0)}***@${domain}`;
}

export async function upsertEmailDelivery(data: {
  jobId: string;
  template: string;
  recipient: string;
  status: string;
  attemptsMade?: number;
  maxAttempts?: number;
  lastError?: string | null;
  providerMessageId?: string | null;
}) {
  const hash = recipientHash(data.recipient);
  await db
    .insert(emailDeliveries)
    .values({
      jobId: data.jobId,
      template: data.template,
      recipientHash: hash,
      recipientMasked: recipientMasked(data.recipient),
      status: data.status,
      attemptsMade: data.attemptsMade ?? 0,
      maxAttempts: data.maxAttempts ?? 3,
      lastError: data.lastError ?? null,
      providerMessageId: data.providerMessageId ?? null,
    })
    .onConflictDoUpdate({
      target: emailDeliveries.jobId,
      set: {
        status: data.status,
        attemptsMade: data.attemptsMade ?? 0,
        maxAttempts: data.maxAttempts ?? 3,
        lastError: data.lastError ?? null,
        providerMessageId: data.providerMessageId ?? null,
        updatedAt: new Date(),
      },
    });
}

export async function markEmailDeliveryAttempt(data: {
  jobId: string;
  attemptsMade: number;
  status: string;
  lastError?: string | null;
}) {
  await db
    .update(emailDeliveries)
    .set({
      attemptsMade: data.attemptsMade,
      status: data.status,
      lastError: data.lastError ?? null,
      updatedAt: new Date(),
    })
    .where(eq(emailDeliveries.jobId, data.jobId));
}

export async function markEmailDeliverySent(data: {
  jobId: string;
  providerMessageId?: string | null;
}) {
  await db
    .update(emailDeliveries)
    .set({
      status: "sent",
      sentAt: new Date(),
      providerMessageId: data.providerMessageId ?? null,
      updatedAt: new Date(),
    })
    .where(eq(emailDeliveries.jobId, data.jobId));
}

export async function markEmailDeliveryDeadLettered(data: {
  jobId: string;
  lastError?: string | null;
}) {
  await db
    .update(emailDeliveries)
    .set({
      status: "dead_lettered",
      deadLetteredAt: new Date(),
      lastError: data.lastError ?? null,
      updatedAt: new Date(),
    })
    .where(eq(emailDeliveries.jobId, data.jobId));
}

export async function createDlqEntry(data: {
  deliveryId: string | null;
  originalJobId: string;
  dlqJobId: string;
  template: string;
  recipient: string;
  payloadSummary: Record<string, unknown>;
  errorMessage: string;
  errorStack?: string | null;
  attemptsMade: number;
}) {
  await db.insert(emailDlqEntries).values({
    deliveryId: data.deliveryId,
    originalJobId: data.originalJobId,
    dlqJobId: data.dlqJobId,
    template: data.template,
    recipientHash: recipientHash(data.recipient),
    payloadSummary: data.payloadSummary,
    errorMessage: data.errorMessage,
    errorStack: data.errorStack ?? null,
    attemptsMade: data.attemptsMade,
    status: "open",
  });
}

export async function markDlqEntryReplayed(dlqJobId: string) {
  await db
    .update(emailDlqEntries)
    .set({ status: "replayed", replayedAt: new Date() })
    .where(eq(emailDlqEntries.dlqJobId, dlqJobId));
}

export async function markDlqEntryDiscarded(dlqJobId: string) {
  await db
    .update(emailDlqEntries)
    .set({ status: "discarded" })
    .where(eq(emailDlqEntries.dlqJobId, dlqJobId));
}
