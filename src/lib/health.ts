import { pingDatabase } from "@/db/health";
import { pingRedis } from "./redis-health";
import { emailQueue } from "./queue";

export type ServiceStatus = "up" | "down";

export interface ProbeResult {
  status: ServiceStatus;
  latencyMs?: number;
  error?: string;
}

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

async function withTimeout<T>(fn: () => Promise<T>, timeoutMs: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("timed out")), timeoutMs);
  });
  try {
    return await Promise.race([fn(), timeout]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function probePostgres(timeoutMs = 2000): Promise<ProbeResult> {
  const start = Date.now();
  try {
    const ok = await withTimeout(() => pingDatabase(timeoutMs), timeoutMs);
    return { status: ok ? "up" : "down", latencyMs: Date.now() - start };
  } catch (err) {
    return { status: "down", latencyMs: Date.now() - start, error: errorMessage(err) };
  }
}

export async function probeRedis(timeoutMs = 2000): Promise<ProbeResult> {
  const start = Date.now();
  try {
    const ok = await withTimeout(() => pingRedis(timeoutMs), timeoutMs);
    return { status: ok ? "up" : "down", latencyMs: Date.now() - start };
  } catch (err) {
    return { status: "down", latencyMs: Date.now() - start, error: errorMessage(err) };
  }
}

export async function probeBullmq(timeoutMs = 3000): Promise<ProbeResult> {
  const start = Date.now();
  try {
    await withTimeout(
      () => emailQueue.getJobCounts("waiting", "active", "completed", "failed"),
      timeoutMs,
    );
    return { status: "up", latencyMs: Date.now() - start };
  } catch (err) {
    return { status: "down", latencyMs: Date.now() - start, error: errorMessage(err) };
  }
}

export async function probeSmtp(): Promise<ProbeResult> {
  const start = Date.now();
  const apiKey = process.env.BREVO_API_KEY;
  const senderEmail = process.env.BREVO_SENDER_EMAIL;
  if (!apiKey || !senderEmail) {
    return {
      status: "down",
      latencyMs: Date.now() - start,
      error: "Missing BREVO_API_KEY or BREVO_SENDER_EMAIL",
    };
  }
  return { status: "up", latencyMs: Date.now() - start };
}
