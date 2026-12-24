import { GatewayError, idempotencyConflictError, webhookDuplicateError } from "@/features/payments/errors"
import type { PaymentGatewayPort } from "@/features/payments/ports/payment-gateway.port"
import type { CreateIntentInput, CreateIntentOutput, RefundInput, RefundOutput, VerifyWebhookInput, VerifyWebhookOutput } from "@/features/payments/schemas"
import {
  deleteIdempotencyRecord,
  getIdempotencyRecord,
  hashRequest,
  recordWebhookEvent,
  saveIdempotencyRecord,
} from "../repositories"

const ORDERS_SCOPE = "razorpay:orders"
const REFUNDS_SCOPE = "razorpay:refunds"

export type PaymentService = {
  createIntent(input: CreateIntentInput, idempotencyKey?: string): Promise<CreateIntentOutput>
  refund(input: RefundInput): Promise<RefundOutput>
  verifyWebhook(input: VerifyWebhookInput): Promise<VerifyWebhookOutput>
}

export function createPaymentService(port: PaymentGatewayPort): PaymentService {
  return {
    async createIntent(input, idempotencyKey) {
      if (idempotencyKey) {
        const record = await getIdempotencyRecord(ORDERS_SCOPE, idempotencyKey)
        const requestHash = hashRequest(input)
if (record) {
           if (record.requestHash !== requestHash) {
             throw idempotencyConflictError("idempotency key replay with different payload")
           }
           if (record.expiresAt <= new Date()) {
             await deleteIdempotencyRecord(ORDERS_SCOPE, idempotencyKey)
           } else {
             return record.responseSnapshot as CreateIntentOutput
           }
         }
        const output = await port.createIntent(input)
        await saveIdempotencyRecord(ORDERS_SCOPE, idempotencyKey, requestHash, output)
        return output
      }
      return port.createIntent(input)
    },

    async refund(input) {
      const record = await getIdempotencyRecord(REFUNDS_SCOPE, input.idempotencyKey)
      const requestHash = hashRequest(input)
if (record) {
         if (record.requestHash !== requestHash) {
           throw idempotencyConflictError("idempotency key replay with different payload")
         }
         if (record.expiresAt <= new Date()) {
           await deleteIdempotencyRecord(REFUNDS_SCOPE, input.idempotencyKey)
         } else {
           return record.responseSnapshot as RefundOutput
         }
       }
      const output = await port.refund(input)
      await saveIdempotencyRecord(REFUNDS_SCOPE, input.idempotencyKey, requestHash, output)
      return output
    },

    async verifyWebhook(input) {
      const output = await port.verifyWebhook(input)
      const hash = hashRequest(input.rawBody instanceof Buffer ? input.rawBody.toString("utf8") : input.rawBody)
      const inserted = await recordWebhookEvent("razorpay", output.providerEventId, hash)
      if (!inserted) {
        throw webhookDuplicateError("duplicate webhook event")
      }
      return output
    },
  }
}

export { GatewayError }
