import crypto from "node:crypto"
import { eq, and, lt } from "drizzle-orm"

import { db } from "@/db/client"
import { idempotencyKeys, webhookEvents } from "@/db/schema"

export type IdempotencyRecord = {
  scope: string
  key: string
  requestHash: string
  responseSnapshot: unknown
  expiresAt: Date
}

export function hashRequest(payload: unknown): string {
  function canonicalize(value: unknown): string {
    if (Array.isArray(value)) {
      return "[" + value.map(canonicalize).join(",") + "]"
    }
    if (value !== null && typeof value === "object") {
      const keys = Object.keys(value as object).sort()
      return "{" + keys.map((k) => JSON.stringify(k) + ":" + canonicalize((value as Record<string, unknown>)[k])).join(",") + "}"
    }
    return JSON.stringify(value)
  }
  const canonical = canonicalize(payload)
  return crypto.createHash("sha256").update(canonical).digest("hex")
}

export async function getIdempotencyRecord(scope: string, key: string): Promise<IdempotencyRecord | null> {
  const rows = await db
    .select()
    .from(idempotencyKeys)
    .where(and(eq(idempotencyKeys.scope, scope), eq(idempotencyKeys.key, key)))
    .limit(1)
  if (!rows[0]) return null
  const row = rows[0]
  return {
    scope: row.scope,
    key: row.key,
    requestHash: row.requestHash,
    responseSnapshot: row.responseSnapshot,
    expiresAt: row.expiresAt,
  }
}

export async function saveIdempotencyRecord(
  scope: string,
  key: string,
  requestHash: string,
  responseSnapshot: unknown,
  ttlMs: number = 24 * 60 * 60 * 1000,
): Promise<void> {
  const expiresAt = new Date(Date.now() + ttlMs)
  await db
    .insert(idempotencyKeys)
    .values({
      scope,
      key,
      requestHash,
      responseSnapshot: responseSnapshot,
      expiresAt,
    })
    .onConflictDoNothing()
}

export async function recordWebhookEventGlobal(
  provider: string,
  eventId: string,
  payloadHash: string,
): Promise<boolean> {
  try {
    await db.insert(webhookEvents).values({
      provider,
      eventId,
      payloadHash,
    });
    return true;
  } catch (error) {
    if ((error as { code?: string }).code === "23505") {
      return false;
    }
    throw error;
  }
}

export async function removeWebhookEvent(
  provider: string,
  eventId: string,
): Promise<void> {
  await db.delete(webhookEvents)
    .where(and(eq(webhookEvents.provider, provider), eq(webhookEvents.eventId, eventId)))
}

export async function deleteIdempotencyRecord(scope: string, key: string): Promise<void> {
  await db.delete(idempotencyKeys).where(and(eq(idempotencyKeys.scope, scope), eq(idempotencyKeys.key, key)))
}

export async function cleanupExpiredIdempotencyKeys(): Promise<void> {
  await db.delete(idempotencyKeys).where(lt(idempotencyKeys.expiresAt, new Date()))
}
