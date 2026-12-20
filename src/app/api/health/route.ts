import { pingDatabase } from "@/db/health";
import { checkRateLimit } from "@/lib/ratelimit";
import { pingRedis } from "@/lib/redis-health";
import { headers } from "next/headers";
import { NextResponse } from "next/server";

export async function GET() {
    await headers();
   const { allowed, retryAfterSeconds } = await checkRateLimit({
        identifier: `health-check`,
        capacity: 10,
        refillRate: 1,
        cost: 1,
      });
  
   if (!allowed) {
        return NextResponse.json(
          { message: "Too many sign-in attempts. Please try again later." },
          { status: 429, headers: { "Retry-After": String(retryAfterSeconds) } }
        );
      }
  const [database, redisOk] = await Promise.all([
    pingDatabase(),
    pingRedis(),
  ]);
  const isHealthy = database && redisOk;

  console.log(
    `Health check result: database=${database} redis=${redisOk} healthy=${isHealthy}`
  );

  return new Response(JSON.stringify({ isHealthy, database, redis: redisOk }), {
    status: isHealthy ? 200 : 503,
    headers: { "Content-Type": "application/json" },
  });
}