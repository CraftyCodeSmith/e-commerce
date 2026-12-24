import { z } from "zod"

export const Currency = z.enum(["INR", "USD", "GBP", "EUR"])

export const CreateIntentInputSchema = z.object({
  amountMinor: z.number().int().positive(),
  currency: Currency.default("INR"),
  receiptKey: z.string().min(1).max(40),
  orderId: z.string().uuid().optional(),
  metadata: z.record(z.string(), z.unknown()).optional().default({}),
})
export type CreateIntentInput = z.input<typeof CreateIntentInputSchema>

export const CreateIntentOutputSchema = z.object({
  intentId: z.string(),
  providerStatus: z.string(),
  checkoutPayload: z.record(z.string(), z.unknown()),
  amountMinor: z.number().int(),
  currency: z.string(),
})
export type CreateIntentOutput = z.output<typeof CreateIntentOutputSchema>

export const RefundInputSchema = z.object({
  paymentId: z.string(),
  amountMinor: z.number().int().positive().optional(),
  idempotencyKey: z.string().min(1),
  notes: z.record(z.string(), z.string()).optional().default({}),
  reason: z.string().optional(),
})
export type RefundInput = z.input<typeof RefundInputSchema>

export const RefundOutputSchema = z.object({
  refundId: z.string(),
  status: z.string(),
  amountMinor: z.number().int(),
})
export type RefundOutput = z.output<typeof RefundOutputSchema>

export const WebhookEventType = z.union([
  z.literal("payment.captured"),
  z.literal("payment.failed"),
  z.literal("refund.created"),
  z.literal("refund.processed"),
  z.literal("refund.failed"),
  z.literal("order.paid"),
])
export type WebhookEventType = z.output<typeof WebhookEventType>

export const VerifyWebhookInputSchema = z.object({
  rawBody: z.instanceof(Buffer).or(z.string()),
  signatureHeader: z.string().min(1),
  webhookSecret: z.string().min(1).optional(),
})
export type VerifyWebhookInput = z.input<typeof VerifyWebhookInputSchema>

export const VerifyWebhookOutputSchema = z.object({
  eventType: WebhookEventType,
  providerEventId: z.string(),
  intentId: z.string().optional(),
  paymentId: z.string().optional(),
  refundId: z.string().optional(),
  amountMinor: z.number().int().optional(),
  currency: z.string().optional(),
})
export type VerifyWebhookOutput = z.output<typeof VerifyWebhookOutputSchema>
