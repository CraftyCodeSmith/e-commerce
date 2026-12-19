import { NextRequest, NextResponse } from 'next/server';
import { checkRateLimit } from './ratelimit';

type RouteContext = { params?: Promise<Record<string, string>> };
type RouteHandler = (req: NextRequest, context: RouteContext) => Promise<NextResponse> | NextResponse;

interface RateLimitOptions {
  capacity?: number;
  refillRate?: number;
  cost?: number;
  getIdentifier?: (req: NextRequest) => Promise<string> | string;
}

export function withRateLimit(handler: RouteHandler, options: RateLimitOptions = {}): RouteHandler {
  const { capacity = 10, refillRate = 1, cost = 1, getIdentifier } = options;

  return async (req: NextRequest, context: RouteContext) => {
    try {
      const ip =
        req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
        req.headers.get('x-real-ip') ||
        '127.0.0.1';

      const identifier = getIdentifier
        ? await getIdentifier(req)
        : `${ip}:${req.nextUrl.pathname}`;

      const { allowed, remaining, retryAfterSeconds } = await checkRateLimit({
        identifier,
        capacity,
        refillRate,
        cost,
      });

      if (!allowed) {
        return NextResponse.json(
          { error: 'Too many requests. Please try again later.' },
          {
            status: 429,
            headers: {
              'Retry-After': retryAfterSeconds.toString(),
              'X-RateLimit-Limit': capacity.toString(),
              'X-RateLimit-Remaining': '0',
            },
          }
        );
      }

      const response = await handler(req, context);
      response.headers.set('X-RateLimit-Limit', capacity.toString());
      response.headers.set('X-RateLimit-Remaining', remaining.toString());

      return response;
    } catch (error) {
      console.error('[RateLimiter] Redis error, failing open:', error);
      return handler(req, context);
    }
  };
}
