import { pingDatabase } from "@/db/health";

export async function GET() {
  const isHealthy = await pingDatabase();
  console.log(`Health check result: ${isHealthy ? "healthy" : "unhealthy"}`);
  return new Response(JSON.stringify({ isHealthy }), {
    headers: { 'Content-Type': 'application/json' },
  });
}