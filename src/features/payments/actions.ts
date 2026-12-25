"use server"

import { createPaymentService } from "@/features/payments/services/payment-service"
import { RazorpayAdapter } from "@/features/payments/adapters/razorpay/razorpay-adapter"
import { z } from "zod"
import type { RefundInput } from "@/features/payments/schemas"
import { refundPayment } from "@/features/payments/settlement-service"

const RefundActionInputSchema = z.object({
  paymentId: z.string().min(1),
  amountMinor: z.number().int().positive().optional(),
  idempotencyKey: z.string().min(1).optional(),
  notes: z.record(z.string(), z.string()).optional().default({}),
  reason: z.string().optional(),
})
export type RefundActionInput = z.infer<typeof RefundActionInputSchema>

export type RefundActionError = {
  code:
    | "VALIDATION_ERROR"
    | "IDEMPOTENCY_CONFLICT"
    | "INTERNAL_ERROR"
  message: string
  details?: unknown
}

export type RefundActionSuccess = {
  ok: true
  refundId: string
  status: string
  amountMinor: number
}

export type RefundActionResult = RefundActionSuccess | { ok: false; error: RefundActionError }

export async function refundAction(input: unknown): Promise<RefundActionResult> {
  const parsed = RefundActionInputSchema.safeParse(input)
  if (!parsed.success) {
    return {
      ok: false,
      error: {
        code: "VALIDATION_ERROR",
        message: "Invalid refund request",
        details: parsed.error.flatten(),
      },
    }
  }

  const { idempotencyKey, ...rest } = parsed.data
  const refundInput: RefundInput = {
    ...rest,
    idempotencyKey: idempotencyKey ?? crypto.randomUUID(),
  }

  try {
    const service = createPaymentService(new RazorpayAdapter())
    const output = await service.refund(refundInput)
    return {
      ok: true,
      refundId: output.refundId,
      status: output.status,
      amountMinor: output.amountMinor,
    }
  } catch (e: unknown) {
    const err = e as { code?: string; message?: string; details?: unknown }
    if (err.code === "idempotency_conflict") {
      return {
        ok: false,
        error: {
          code: "IDEMPOTENCY_CONFLICT",
          message: err.message ?? "Idempotency key replayed with a different payload",
          details: err.details,
        },
      }
    }
    return {
      ok: false,
      error: {
        code: "INTERNAL_ERROR",
        message: err.message ?? "Refund failed. Please try again.",
      },
    }
  }
}

export async function adminRefundAction(input: unknown): Promise<RefundActionResult> {
  const parsed = RefundActionInputSchema.safeParse(input)
  if (!parsed.success) {
    return {
      ok: false,
      error: {
        code: "VALIDATION_ERROR",
        message: "Invalid refund request",
        details: parsed.error.flatten(),
      },
    }
  }
  const amountMinor = parsed.data.amountMinor ?? 0
  if (amountMinor <= 0) {
    return {
      ok: false,
      error: { code: "VALIDATION_ERROR", message: "amountMinor must be > 0" },
    }
  }
  try {
    await refundPayment({ orderId: parsed.data.paymentId, amountMinor, currency: "INR" })
    return {
      ok: true,
      refundId: parsed.data.paymentId,
      status: "REFUNDED",
      amountMinor,
    }
  } catch (e: unknown) {
    const err = e as { message?: string }
    return {
      ok: false,
      error: { code: "INTERNAL_ERROR", message: err.message ?? "Refund failed" },
    }
  }
}
