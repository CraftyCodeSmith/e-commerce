import Redis from "ioredis";

const globalForRedis = globalThis as unknown as {
  redis: Redis | undefined;
  queueRedis: Redis | undefined;
};

export const redis = globalForRedis.redis ?? new Redis(process.env.REDIS_URL || "redis://localhost:6379", {
  maxRetriesPerRequest: 3,
});

export const queueRedis =
  globalForRedis.queueRedis ??
  new Redis(process.env.REDIS_URL || "redis://localhost:6379", {
    maxRetriesPerRequest: null,
  });

redis.on("error", (error) => {
  console.error("[Redis] Connection error:", error.message);
});

queueRedis.on("error", (error) => {
  console.error("[queueRedis] Connection error:", error.message);
});