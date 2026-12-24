import "server-only"
import crypto from "node:crypto"

import { webhookInvalidSignatureError } from "@/features/payments/errors"
import type { WebhookEventType, VerifyWebhookOutput } from "@/features/payments/schemas"

type RazorpayWebhookPayload = {
  event?: string
  payload?: {
    payment?: { entity?: Record<string, unknown> }
    refund?: { entity?: Record<string, unknown> }
    order?: { entity?: Record<string, unknown> }
  }
}

function constantTimeEqual(a: Buffer, b: Buffer): boolean {
  if (a.length !== b.length) return false
  return crypto.timingSafeEqual(a, b)
}

function hmacSha256(secret: string, body: Buffer | string): Buffer {
  return crypto.createHmac("sha256", secret).update(body).digest()
}

function getSecrets(primary?: string): string[] {
  const secrets: string[] = []
  if (primary) secrets.push(primary)
  const envPrimary = process.env.RAZORPAY_WEBHOOK_SECRET
  if (envPrimary && !secrets.includes(envPrimary)) secrets.push(envPrimary)
  const previous = process.env.RAZORPAY_WEBHOOK_SECRET_PREVIOUS
  if (previous && !secrets.includes(previous)) secrets.push(previous)
  return secrets
}

export function verifyRazorpayWebhook(
  rawBody: Buffer | string,
  signatureHeader: string,
  webhookSecret?: string,
): VerifyWebhookOutput {
  if (!signatureHeader) {
    throw webhookInvalidSignatureError("missing signature header")
  }

  const bodyBuffer = typeof rawBody === "string" ? Buffer.from(rawBody, "utf8") : rawBody
  const sigBuffer = Buffer.from(signatureHeader, "hex")
  // validate hex format
  if (sigBuffer.length === 0 || sigBuffer.toString("hex") !== signatureHeader.toLowerCase()) {
    throw webhookInvalidSignatureError("invalid signature format")
  }

  const secrets = getSecrets(webhookSecret)
  if (secrets.length === 0) {
    throw webhookInvalidSignatureError("no webhook secret configured")
  }

  let matched = false
  for (const secret of secrets) {
    const expected = hmacSha256(secret, bodyBuffer)
    if (constantTimeEqual(expected, sigBuffer)) {
      matched = true
      break
    }
  }

  if (!matched) {
    throw webhookInvalidSignatureError("signature mismatch")
  }

  let parsed: RazorpayWebhookPayload
  try {
    parsed = JSON.parse(bodyBuffer.toString("utf8")) as RazorpayWebhookPayload
  } catch {
    throw webhookInvalidSignatureError("malformed body")
  }

  const event = parsed.event
  const allowed: WebhookEventType[] = [
    "payment.captured",
    "payment.failed",
    "refund.created",
    "refund.processed",
    "refund.failed",
    "order.paid",
  ]
  if (!event || !allowed.includes(event as WebhookEventType)) {
    throw webhookInvalidSignatureError(`unknown event type: ${event}`)
  }

  const eventType = event as WebhookEventType
  const paymentEntity = parsed.payload?.payment?.entity
  const refundEntity = parsed.payload?.refund?.entity
  const orderEntity = parsed.payload?.order?.entity

const providerEventId =
    (parsed as { id?: string }).id ??
    (paymentEntity?.id as string | undefined) ??
    (refundEntity?.id as string | undefined) ??
    (orderEntity?.id as string | undefined) ??
    `${eventType}:${JSON.stringify(parsed).length}`

  const intentId =
    (paymentEntity?.order_id as string | undefined) ??
    (refundEntity?.payment_id as string | undefined) ??
    (orderEntity?.id as string | undefined)

  const paymentId = paymentEntity?.id as string | undefined
  const refundId = refundEntity?.id as string | undefined
  const amountMinor = (paymentEntity?.amount ?? refundEntity?.amount ?? orderEntity?.amount) as number | undefined
  const currency = (paymentEntity?.currency ?? refundEntity?.currency ?? orderEntity?.currency) as string | undefined

  return {
    eventType,
    providerEventId,
    intentId,
    paymentId,
    refundId,
    amountMinor: typeof amountMinor === "number" ? amountMinor : undefined,
    currency,
  }
}
