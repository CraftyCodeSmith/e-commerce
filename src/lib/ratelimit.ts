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
