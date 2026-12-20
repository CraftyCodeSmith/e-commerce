import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";

import * as schema from "@/db/schema";
import * as authSchema from "@/db/auth-schema";
import * as emailQueueSchema from "@/db/email-queue-schema";

const {
  DATABASE_HOST,
  DATABASE_PORT,
  DATABASE_USER,
  DATABASE_PASSWORD,
  DATABASE_NAME,
} = process.env;

if (!DATABASE_HOST || !DATABASE_USER || !DATABASE_PASSWORD) {
  throw new Error(
    "Missing DB env vars (DATABASE_HOST/DATABASE_USER/DATABASE_PASSWORD)",
  );
}
const client = postgres({
  host: DATABASE_HOST,
  port: DATABASE_PORT ? parseInt(DATABASE_PORT, 10) : 5432,
  database: DATABASE_NAME ?? "postgres",
  user: DATABASE_USER,
  password: DATABASE_PASSWORD,
  max: 10,
});
export const db = drizzle(client, { schema, ...authSchema, ...emailQueueSchema });
export { client as pgClient };
