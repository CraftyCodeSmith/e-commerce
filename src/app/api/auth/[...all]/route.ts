import { NextResponse, type NextRequest } from "next/server";
import { auth } from "@/lib/auth";
import { toNextJsHandler } from "better-auth/next-js";
import { checkRateLimit, checkAuthRateLimit } from "@/lib/ratelimit";
import { redis } from "@/lib/redis";
import { getClientIP } from "@/lib/ip";

const MAX_FAILURES = 5;
const LOCKOUT_SECONDS = 15 * 60;
const FAILURE_TTL_SECONDS = 15 * 60;
const RATE_LIMIT_CAPACITY = 5;
const RATE_LIMIT_REFILL_PER_SECOND = 1 / 60;

const handler = toNextJsHandler(auth);

function normalizeEmail(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim().toLowerCase();
  return trimmed.length > 0 ? trimmed : null;
}

async function getBodyEmail(req: NextRequest): Promise<string | null> {
  try {
    const body = await req.clone().json();
    return normalizeEmail(body?.email);
  } catch {
    return null;
  }
}

async function getSignInEmail(req: NextRequest): Promise<string | null> {
  if (!req.nextUrl.pathname.endsWith("/sign-in/email")) return null;
  return getBodyEmail(req);
}

async function rateLimitForAuthPath(
  req: NextRequest,
): Promise<NextResponse | null> {
  const pathname = req.nextUrl.pathname;
  let kind: "signup" | "reset";
  if (pathname.endsWith("/sign-up/email")) kind = "signup";
  else if (pathname.endsWith("/request-password-reset")) kind = "reset";
  else return null;

  const ip = getClientIP(req.headers);
  const email = await getBodyEmail(req);

  const rejection = await checkAuthRateLimit({
    kind,
    ipIdentifier: `ip:${ip ?? "unknown"}`,
    emailIdentifier: email ? `email:${email}` : undefined,
  });

  if (!rejection.allowed) {
    return NextResponse.json(
      { message: "Too many requests. Please try again later." },
      { status: 429, headers: { "Retry-After": String(rejection.retryAfterSeconds) } },
    );
  }
  return null;
}

async function isLocked(email: string): Promise<number> {
  try {
    return await redis.ttl(`login:lock:${email}`);
  } catch (error) {
    console.error("[Login] Lockout check failed, continuing:", error);
    return 0;
  }
}

async function recordFailure(email: string): Promise<void> {
  try {
    const key = `login:failures:${email}`;
    const failures = await redis.incr(key);
    if (failures === 1) {
      await redis.expire(key, FAILURE_TTL_SECONDS);
    }
    if (failures >= MAX_FAILURES) {
      await redis.set(`login:lock:${email}`, "1", "EX", LOCKOUT_SECONDS);
      await redis.del(key, `ratelimit:tb:login:${email}`);
    }
  } catch (error) {
    console.error("[Login] Failure recording failed:", error);
  }
}

async function clearAuthState(email: string): Promise<void> {
  try {
    await redis.del(
      `login:failures:${email}`,
      `login:lock:${email}`,
      `ratelimit:tb:login:${email}`
    );
  } catch (error) {
    console.error("[Login] Auth state reset failed:", error);
  }
}

export async function POST(req: NextRequest) {
  const pathLimit = await rateLimitForAuthPath(req);
  if (pathLimit) return pathLimit;

  const email = await getSignInEmail(req);

  if (email) {
    const lockTtl = await isLocked(email);
    if (lockTtl > 0) {
      return NextResponse.json(
        { message: "Too many failed sign-in attempts. Please try again later." },
        { status: 429, headers: { "Retry-After": String(lockTtl) } }
      );
    }

    const { allowed, retryAfterSeconds } = await checkRateLimit({
      identifier: `login:${email}`,
      capacity: RATE_LIMIT_CAPACITY,
      refillRate: RATE_LIMIT_REFILL_PER_SECOND,
      cost: 1,
    });

    if (!allowed) {
      return NextResponse.json(
        { message: "Too many sign-in attempts. Please try again later." },
        { status: 429, headers: { "Retry-After": String(retryAfterSeconds) } }
      );
    }
  }

  const response = await handler.POST(req);

  if (email) {
    if (response.ok) {
      await clearAuthState(email);
    } else if (response.status === 400 || response.status === 401) {
      await recordFailure(email);
    }
  }

  return response;
}

export const { GET, PATCH, PUT, DELETE } = handler;
