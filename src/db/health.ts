import { sql } from "drizzle-orm";
import { db } from "./client";

export async function pingDatabase(timeoutMs = 2000): Promise<boolean> {
  try {
    await Promise.race([
      db.execute(sql`select 1`),
      new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), timeoutMs)),
    ])
    return true
  } catch {
    return false
  }
}