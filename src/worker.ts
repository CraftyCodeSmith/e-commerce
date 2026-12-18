/**
 * BullMQ background worker (ADR-001: isolated from HTTP handlers).
 *
 * Run locally: npx tsx src/worker.ts
 * In production run as a separate container/service with a restart policy.
 *
 * TODO: register BullMQ consumers here (payment settlement, notifications,
 * search/trending indexing, Qdrant embedding sync) per docs/FRD.md.
 */

console.log("[worker] starting (no consumers registered yet)");

const shutdown = (signal: string) => {
  console.log(`[worker] received ${signal}, exiting`);
  process.exit(0);
};

process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));
