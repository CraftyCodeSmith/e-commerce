import "server-only"

const DEFAULT_BASE_URL = "https://api.razorpay.com/v1"
const DEFAULT_TIMEOUT_MS = 10_000
const MAX_ATTEMPTS = 3
const BASE_BACKOFF_MS = 500

export type RazorpayClientConfig = {
  keyId: string
  keySecret: string
  baseUrl?: string
  timeoutMs?: number
}

export type RazorpayRequest = {
  method: "GET" | "POST" | "PUT" | "DELETE"
  path: string
  body?: unknown
}

export type RazorpayResponse<T = unknown> = {
  status: number
  data: T
  headers: Headers
}

function redact(value: unknown): unknown {
  if (typeof value === "string") {
    if (value.length > 8) {
      return "***REDACTED***"
    }
    return value
  }
  if (Array.isArray(value)) {
    return value.map(redact)
  }
  if (value && typeof value === "object") {
    const result: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      const lower = k.toLowerCase()
      if (lower.includes("secret") || lower.includes("signature") || lower.includes("password") || lower.includes("token")) {
        result[k] = "***REDACTED***"
      } else {
        result[k] = redact(v)
      }
    }
    return result
  }
  return value
}

function logStructured(entry: Record<string, unknown>): void {
  try {
    console.log(JSON.stringify(entry))
  } catch {
    // ignore
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function isRetryableStatus(status: number): boolean {
  return status === 429 || status >= 500
}

export class RazorpayClient {
  private readonly keyId: string
  private readonly keySecret: string
  private readonly baseUrl: string
  private readonly timeoutMs: number

  constructor(config: RazorpayClientConfig) {
    this.keyId = config.keyId
    this.keySecret = config.keySecret
    this.baseUrl = (config.baseUrl ?? DEFAULT_BASE_URL).replace(/\/$/, "")
    this.timeoutMs = config.timeoutMs ?? DEFAULT_TIMEOUT_MS
  }

  async request<T = unknown>(req: RazorpayRequest): Promise<RazorpayResponse<T>> {
    const url = `${this.baseUrl}${req.path.startsWith("/") ? req.path : `/${req.path}`}`
    const auth = Buffer.from(`${this.keyId}:${this.keySecret}`).toString("base64")

    let lastError: unknown
    for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
      const controller = new AbortController()
      const timer = setTimeout(() => controller.abort(), this.timeoutMs)
      try {
        const response = await fetch(url, {
          method: req.method,
          headers: {
            "Content-Type": "application/json",
            Authorization: `Basic ${auth}`,
          },
          body: req.body !== undefined ? JSON.stringify(req.body) : undefined,
          signal: controller.signal,
        })

        clearTimeout(timer)

        if (isRetryableStatus(response.status) && attempt < MAX_ATTEMPTS - 1) {
          const retryAfter = response.headers.get("retry-after")
          const delay = retryAfter
            ? parseInt(retryAfter, 10) * 1000
            : BASE_BACKOFF_MS * Math.pow(2, attempt) + Math.random() * 100
          logStructured({ level: "warn", msg: "retryable status", status: response.status, attempt, delay })
          await sleep(delay)
          continue
        }

        let data: T
        const text = await response.text()
        try {
          data = text ? (JSON.parse(text) as T) : (undefined as T)
        } catch {
          data = text as unknown as T
        }

        logStructured({
          level: "info",
          msg: "razorpay response",
          status: response.status,
          path: req.path,
          body: redact(data),
        })

        return { status: response.status, data, headers: response.headers }
      } catch (err) {
        clearTimeout(timer)
        lastError = err
        if (attempt < MAX_ATTEMPTS - 1) {
          const delay = BASE_BACKOFF_MS * Math.pow(2, attempt) + Math.random() * 100
          logStructured({ level: "warn", msg: "network error", attempt, error: (err as Error)?.message })
          await sleep(delay)
          continue
        }
        throw err
      }
    }
    throw lastError
  }
}
