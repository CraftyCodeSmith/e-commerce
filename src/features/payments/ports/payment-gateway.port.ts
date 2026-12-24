import type { CreateIntentInput, CreateIntentOutput, RefundInput, RefundOutput, VerifyWebhookInput, VerifyWebhookOutput } from "@/features/payments/schemas"
import { GatewayError, isGatewayError, type GatewayErrorCode } from "@/features/payments/errors"

export type { GatewayErrorCode }
export { GatewayError, isGatewayError }

export type PaymentGatewayPort = {
  createIntent(input: CreateIntentInput): Promise<CreateIntentOutput>
  refund(input: RefundInput): Promise<RefundOutput>
  verifyWebhook(input: VerifyWebhookInput): Promise<VerifyWebhookOutput>
}

