import { redis } from './redis';


declare module 'ioredis' {
  interface Redis {
    tokenBucket(
      key: string,
      capacity: number,
      refillRate: number, 
      cost: number,       
      now: number         
    ): Promise<[number, number, number]>;
  }
}

const tokenBucketLua = `
  local key = KEYS[1]
  local capacity = tonumber(ARGV[1])
  local refill_rate = tonumber(ARGV[2])
  local cost = tonumber(ARGV[3])
  local now = tonumber(ARGV[4])

  -- Fetch current state from hash
  local state = redis.call('HMGET', key, 'tokens', 'last_refill')
  local tokens = tonumber(state[1])
  local last_refill = tonumber(state[2])

  -- Initialize bucket if it doesn't exist
  if not tokens then
    tokens = capacity
    last_refill = now
  else
    -- Calculate newly generated tokens based on elapsed time
    local elapsed_sec = math.max(0, (now - last_refill) / 1000)
    tokens = math.min(capacity, tokens + (elapsed_sec * refill_rate))
    last_refill = now
  end

  local allowed = 0
  local retry_after_ms = 0

  if tokens >= cost then
    tokens = tokens - cost
    allowed = 1
  else
    local deficit = cost - tokens
    retry_after_ms = math.ceil((deficit / refill_rate) * 1000)
  end

  -- Save updated state and set TTL so idle keys expire automatically
  redis.call('HMSET', key, 'tokens', tokens, 'last_refill', last_refill)
  local ttl_seconds = math.ceil((capacity / refill_rate) * 2)
  redis.call('EXPIRE', key, ttl_seconds)

  return { allowed, tokens, retry_after_ms }
`;

redis.defineCommand('tokenBucket', {
  numberOfKeys: 1,
  lua: tokenBucketLua,
});

export async function checkRateLimit({
  identifier,
  capacity = 10,    
  refillRate = 1,  
  cost = 1,
}: {
  identifier: string;
  capacity?: number;
  refillRate?: number;
  cost?: number;
}) {
  const key = `ratelimit:tb:${identifier}`;
  const [allowed, remaining, retryAfterMs] = await redis.tokenBucket(
    key,
    capacity,
    refillRate,
    cost,
    Date.now()
  );

  return {
    allowed: allowed === 1,
    remaining: Math.floor(remaining),
    retryAfterSeconds: Math.ceil(retryAfterMs / 1000),
  };
}

/**
 * Auth rate limit buckets (Redis-backed, shared across web replicas).
 *
 * Signup: 3/hour per IP, 5/hour per email.
 * Password reset & resend verification: 3/15min per email, 10/hour per IP.
 *
 * Refill rates are tokens per second. `capacity` is the burst size.
 */
export const AUTH_RATE_LIMITS = {
  signup: {
    ip: { capacity: 3, refillRate: 3 / 3600 },
    email: { capacity: 5, refillRate: 5 / 3600 },
  },
  reset: {
    ip: { capacity: 10, refillRate: 10 / 3600 },
    email: { capacity: 3, refillRate: 3 / 900 },
  },
  resendVerification: {
    ip: { capacity: 10, refillRate: 10 / 3600 },
    email: { capacity: 3, refillRate: 3 / 900 },
  },
} as const;

export type AuthRateLimitKind = keyof typeof AUTH_RATE_LIMITS;

interface RateLimitRejection {
  allowed: false;
  retryAfterSeconds: number;
}

interface RateLimitAccepted {
  allowed: true;
}

/**
 * Check every bucket for a kind/identifier pair. Returns the first rejection
 * so the caller can return a single 429 with Retry-After.
 */
export async function checkAuthRateLimit({
  kind,
  ipIdentifier,
  emailIdentifier,
}: {
  kind: AuthRateLimitKind;
  ipIdentifier: string;
  emailIdentifier?: string;
}): Promise<RateLimitRejection | RateLimitAccepted> {
  const rules = AUTH_RATE_LIMITS[kind];

  const ipResult = await checkRateLimit({
    identifier: ipIdentifier,
    capacity: rules.ip.capacity,
    refillRate: rules.ip.refillRate,
    cost: 1,
  });
  if (!ipResult.allowed) {
    return { allowed: false, retryAfterSeconds: ipResult.retryAfterSeconds };
  }

  if (emailIdentifier) {
    const emailResult = await checkRateLimit({
      identifier: emailIdentifier,
      capacity: rules.email.capacity,
      refillRate: rules.email.refillRate,
      cost: 1,
    });
    if (!emailResult.allowed) {
      return { allowed: false, retryAfterSeconds: emailResult.retryAfterSeconds };
    }
  }

  return { allowed: true };
}

