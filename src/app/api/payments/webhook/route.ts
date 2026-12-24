import { NextResponse } from "next/server"

import { RazorpayAdapter } from "@/features/payments/adapters/razorpay/razorpay-adapter"
import { createPaymentService } from "@/features/payments/services/payment-service"
import { GatewayError, isGatewayError } from "@/features/payments/errors"

export async function POST(request: Request): Promise<Response> {
  const signature = request.headers.get("x-razorpay-signature")
  if (!signature) {
    return NextResponse.json({ error: "missing signature" }, { status: 400 })
  }

  const rawBody = await request.text()

  const adapter = new RazorpayAdapter()
  const service = createPaymentService(adapter)

  try {
    const result = await service.verifyWebhook({
      rawBody,
      signatureHeader: signature,
    })
    return NextResponse.json({ ok: true, event: result.eventType })
  } catch (err) {
    if (isGatewayError(err)) {
      const ge = err as GatewayError
      if (ge.code === "webhook_invalid_signature") {
        return NextResponse.json({ error: "invalid signature" }, { status: 400 })
      }
      if (ge.code === "webhook_duplicate") {
        return NextResponse.json({ ok: true, duplicate: true }, { status: 200 })
      }
    }
    console.error("webhook processing error", err)
    return NextResponse.json({ ok: false, error: "internal error" }, { status: 200 })
  }
}
