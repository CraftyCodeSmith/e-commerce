import { probeBullmq, probePostgres, probeRedis, probeSmtp } from "@/lib/health";

const HARD_SERVICES = ["postgres", "redis", "bullmq"] as const;

export async function GET() {
  const checkedAt = new Date().toISOString();

  const [postgres, redis, bullmq, smtp] = await Promise.allSettled([
    probePostgres(),
    probeRedis(),
    probeBullmq(),
    probeSmtp(),
  ]);

  const service = (
    result: PromiseSettledResult<{ status: string; latencyMs?: number; error?: string }>,
  ) => {
    if (result.status === "fulfilled") return result.value;
    return {
      status: "down" as const,
      error: result.reason instanceof Error ? result.reason.message : String(result.reason),
    };
  };

  const services = {
    postgres: service(postgres),
    redis: service(redis),
    bullmq: service(bullmq),
    smtp: service(smtp),
  };

  const hardDown = HARD_SERVICES.some((name) => services[name].status === "down");
  const healthy = !hardDown;

  return Response.json(
    {
      status: healthy ? "ok" : "degraded",
      services,
      checkedAt,
    },
    { status: healthy ? 200 : 503 },
  );
}
