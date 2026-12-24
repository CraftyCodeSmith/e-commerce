import "server-only"

import { RazorpayClient } from "./razorpay-client"
import { verifyRazorpayWebhook } from "./webhook-verifier"
import { GatewayError, type GatewayErrorCode } from "@/features/payments/errors"
import type {
  CreateIntentInput,
  CreateIntentOutput,
  RefundInput,
  RefundOutput,
  VerifyWebhookInput,
  VerifyWebhookOutput,
} from "@/features/payments/schemas"

function mapStatusToCode(status: number): GatewayErrorCode {
  if (status === 400) return "validation"
  if (status === 401 || status === 403) return "authentication"
  if (status === 404) return "not_found"
  if (status === 409) return "idempotency_conflict"
  if (status === 429) return "rate_limited"
  if (status >= 500) return "provider_unavailable"
  return "internal"
}

function isRetryableCode(code: GatewayErrorCode): boolean {
  return code === "rate_limited" || code === "provider_unavailable"
}

function extractErrorMessage(data: unknown): string {
  if (data && typeof data === "object") {
    const obj = data as Record<string, unknown>
    if (obj.error && typeof obj.error === "object") {
      const err = obj.error as Record<string, unknown>
      if (typeof err.description === "string") return err.description
      if (typeof err.reason === "string") return err.reason
    }
    if (typeof obj.message === "string") return obj.message
  }
  return "Razorpay request failed"
}

function toGatewayError(status: number, data: unknown): GatewayError {
  const code = mapStatusToCode(status)
  return new GatewayError({
    message: extractErrorMessage(data),
    code,
    provider: "razorpay",
    statusCode: status,
    isRetryable: isRetryableCode(code),
  })
}

export class RazorpayAdapter {
  private readonly client: RazorpayClient

  constructor(client?: RazorpayClient) {
    if (client) {
      this.client = client
    } else {
      const keyId = process.env.RAZORPAY_KEY_ID
      const keySecret = process.env.RAZORPAY_KEY_SECRET
      if (!keyId || !keySecret) {
        throw new GatewayError({
          message: "Missing RAZORPAY_KEY_ID or RAZORPAY_KEY_SECRET",
          code: "authentication",
          provider: "razorpay",
        })
      }
      this.client = new RazorpayClient({
        keyId,
        keySecret,
        baseUrl: process.env.RAZORPAY_BASE_URL,
      })
    }
  }

  async createIntent(input: CreateIntentInput): Promise<CreateIntentOutput> {
    try {
      const response = await this.client.request<{
        id: string
        status: string
        amount: number
        currency: string
      }>({
        method: "POST",
        path: "/orders",
        body: {
          amount: input.amountMinor,
          currency: input.currency,
          receipt: input.receiptKey,
          notes: input.metadata ?? {},
        },
      })

      if (response.status < 200 || response.status >= 300) {
        throw toGatewayError(response.status, response.data)
      }

      const data = response.data
      return {
        intentId: data.id,
        providerStatus: data.status,
        checkoutPayload: data as unknown as Record<string, unknown>,
        amountMinor: data.amount,
        currency: data.currency,
      }
    } catch (err) {
      if (err instanceof GatewayError) throw err
      throw new GatewayError({
        message: err instanceof Error ? err.message : "provider unavailable",
        code: "provider_unavailable",
        provider: "razorpay",
        isRetryable: true,
        cause: err,
      })
    }
  }

  async refund(input: RefundInput): Promise<RefundOutput> {
    try {
      const body: Record<string, unknown> = { notes: input.notes ?? {} }
      if (input.amountMinor !== undefined) body.amount = input.amountMinor
      if (input.reason) body.notes = { ...(input.notes ?? {}), reason: input.reason }

      const response = await this.client.request<{
        id: string
        status: string
        amount: number
      }>({
        method: "POST",
        path: `/payments/${encodeURIComponent(input.paymentId)}/refund`,
        body,
      })

      if (response.status < 200 || response.status >= 300) {
        throw toGatewayError(response.status, response.data)
      }

      const data = response.data
      const normalizedStatus =
        data.status === "processed" ? "processed" : data.status === "failed" ? "failed" : "pending"
      return {
        refundId: data.id,
        status: normalizedStatus,
        amountMinor: data.amount,
      }
    } catch (err) {
      if (err instanceof GatewayError) throw err
      throw new GatewayError({
        message: err instanceof Error ? err.message : "provider unavailable",
        code: "provider_unavailable",
        provider: "razorpay",
        isRetryable: true,
        cause: err,
      })
    }
  }

  async verifyWebhook(input: VerifyWebhookInput): Promise<VerifyWebhookOutput> {
    return verifyRazorpayWebhook(input.rawBody, input.signatureHeader, input.webhookSecret)
  }

  async getPayment(providerIntentId: string): Promise<{ status: string; amountMinor?: number; currency?: string }> {
    try {
      const response = await this.client.request<{
        id: string
        status: string
        amount: number
        currency: string
      }>({
        method: "GET",
        path: `/payments/${encodeURIComponent(providerIntentId)}`,
      })
      if (response.status < 200 || response.status >= 300) {
        throw toGatewayError(response.status, response.data)
      }
      const data = response.data
      return { status: data.status, amountMinor: data.amount, currency: data.currency }
    } catch (err) {
      if (err instanceof GatewayError) throw err
      throw new GatewayError({
        message: err instanceof Error ? err.message : "provider unavailable",
        code: "provider_unavailable",
        provider: "razorpay",
        isRetryable: true,
        cause: err,
      })
    }
  }
}

export function createRazorpayAdapter(client?: RazorpayClient): RazorpayAdapter {
  return new RazorpayAdapter(client)
}
