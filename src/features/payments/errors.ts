export type GatewayErrorCode =
  | "validation"
  | "not_found"
  | "idempotency_conflict"
  | "authentication"
  | "rate_limited"
  | "provider_unavailable"
  | "webhook_invalid_signature"
  | "webhook_duplicate"
  | "internal"

export class GatewayError extends Error {
  readonly code: GatewayErrorCode
  readonly provider?: string
  readonly statusCode?: number
  readonly isRetryable: boolean

  constructor({
    message,
    code,
    provider,
    statusCode,
    cause,
    isRetryable = false,
  }: {
    message: string
    code: GatewayErrorCode
    provider?: string
    statusCode?: number
    cause?: unknown
    isRetryable?: boolean
  }) {
    super(message, { cause })
    this.name = "GatewayError"
    this.code = code
    this.provider = provider
    this.statusCode = statusCode
    this.isRetryable = isRetryable
  }
}

export function isGatewayError(err: unknown): err is GatewayError {
  return err instanceof GatewayError
}

export function validationError(message: string, provider?: string): GatewayError {
  return new GatewayError({ message, code: "validation", provider })
}

export function authenticationError(message: string, provider?: string): GatewayError {
  return new GatewayError({ message, code: "authentication", provider })
}

export function notFoundError(message: string, provider?: string): GatewayError {
  return new GatewayError({ message, code: "not_found", provider })
}

export function idempotencyConflictError(message: string, provider?: string): GatewayError {
  return new GatewayError({ message, code: "idempotency_conflict", provider })
}

export function rateLimitedError(message: string, provider?: string): GatewayError {
  return new GatewayError({ message, code: "rate_limited", provider, isRetryable: true })
}

export function providerUnavailableError(message: string, provider?: string): GatewayError {
  return new GatewayError({ message, code: "provider_unavailable", provider, isRetryable: true })
}

export function webhookInvalidSignatureError(message: string): GatewayError {
  return new GatewayError({ message, code: "webhook_invalid_signature" })
}

export function webhookDuplicateError(message: string): GatewayError {
  return new GatewayError({ message, code: "webhook_duplicate" })
}

export function internalError(message: string, provider?: string): GatewayError {
  return new GatewayError({ message, code: "internal", provider })
}
