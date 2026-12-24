"use server"

import { headers } from "next/headers"
import { z } from "zod"

import { runCheckout } from "@/features/checkout/service"
import { CheckoutItemSchema } from "@/features/checkout/schemas"
import { getServerSession } from "@/lib/auth-utils"
import { checkRateLimit } from "@/lib/ratelimit"
import { getClientIP } from "@/lib/ip"

const CHECKOUT_PER_USER = { capacity: 10, refillRate: 10 / 900 }
const CHECKOUT_PER_IP = { capacity: 30, refillRate: 30 / 3600 }

const CheckoutActionInputSchema = z.object({
  idempotencyKey: z.string().min(1).max(255),
  items: z.array(CheckoutItemSchema).min(1),
  currency: z.string().length(3).default("INR"),
})
export type CheckoutActionInput = z.infer<typeof CheckoutActionInputSchema>

export type CheckoutActionError = {
  code:
    | "UNAUTHENTICATED"
    | "EMAIL_NOT_VERIFIED"
    | "VALIDATION_ERROR"
    | "IDEMPOTENCY_KEY_INVALID"
    | "IDEMPOTENCY_CONFLICT"
    | "INSUFFICIENT_STOCK"
    | "PRODUCT_UNAVAILABLE"
    | "RATE_LIMITED"
    | "INTERNAL_ERROR"
  message: string
  retryAfterSeconds?: number
  details?: unknown
}

export type CheckoutActionSuccess = {
  ok: true
  replay: boolean
  orderId: string
  status: "PENDING_PAYMENT"
  currency: string
  subtotalMinor: number
  taxMinor: number
  totalMinor: number
  itemCount: number
  reservationExpiresAt: string
}

export type CheckoutActionResult =
  | CheckoutActionSuccess
  | { ok: false; error: CheckoutActionError }

export async function checkoutAction(
  input: unknown,
): Promise<CheckoutActionResult> {
  const parsed = CheckoutActionInputSchema.safeParse(input)
  if (!parsed.success) {
    return {
      ok: false,
      error: {
        code: "VALIDATION_ERROR",
        message: "Invalid checkout request",
        details: parsed.error.flatten(),
      },
    }
  }

  const session = await getServerSession()
  if (!session) {
    return {
      ok: false,
      error: { code: "UNAUTHENTICATED", message: "Authentication required" },
    }
  }
  if (!session.user.emailVerified) {
    return {
      ok: false,
      error: { code: "EMAIL_NOT_VERIFIED", message: "Email not verified" },
    }
  }

  const ip = getClientIP(await headers())
  const userResult = await checkRateLimit({
    identifier: `checkout:user:${session.user.id}`,
    ...CHECKOUT_PER_USER,
  })
  if (!userResult.allowed) {
    return {
      ok: false,
      error: {
        code: "RATE_LIMITED",
        message: "Too many checkout attempts. Please try again later.",
        retryAfterSeconds: userResult.retryAfterSeconds,
      },
    }
  }

  const ipResult = await checkRateLimit({
    identifier: `checkout:ip:${ip ?? "unknown"}`,
    ...CHECKOUT_PER_IP,
  })
  if (!ipResult.allowed) {
    return {
      ok: false,
      error: {
        code: "RATE_LIMITED",
        message: "Too many checkout attempts. Please try again later.",
        retryAfterSeconds: ipResult.retryAfterSeconds,
      },
    }
  }

  try {
    const { idempotencyKey, items, currency } = parsed.data
    const result = await runCheckout(session.user.id, idempotencyKey, {
      items,
      currency,
    })
    return mapResult(result)
  } catch (e: unknown) {
    const err = e as {
      status?: number
      code?: string
      message?: string
      details?: unknown
    }
    if (err.code) {
      return {
        ok: false,
        error: {
          code: err.code as CheckoutActionError["code"],
          message: err.message ?? err.code,
          details: err.details,
          retryAfterSeconds: undefined,
        },
      }
    }
    return {
      ok: false,
      error: {
        code: "INTERNAL_ERROR",
        message: "Checkout failed. Please try again.",
      },
    }
  }
}

function mapResult(result: {
  replay: boolean
  statusCode: number
  body: {
    orderId: string
    status: string
    currency: string
    subtotalMinor: number
    taxMinor: number
    totalMinor: number
    itemCount: number
    reservationExpiresAt: string
  }
}): CheckoutActionResult {
  return {
    ok: true,
    replay: result.replay,
    orderId: result.body.orderId,
    status: result.body.status as "PENDING_PAYMENT",
    currency: result.body.currency,
    subtotalMinor: result.body.subtotalMinor,
    taxMinor: result.body.taxMinor,
    totalMinor: result.body.totalMinor,
    itemCount: result.body.itemCount,
    reservationExpiresAt: result.body.reservationExpiresAt,
  }
}
