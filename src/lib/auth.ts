import { db } from "@/db/client";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { admin } from "better-auth/plugins";
import * as schema from "@/db/schema";
import * as authSchema from "@/db/auth-schema";
export const auth = betterAuth({
  baseURL: process.env.BETTER_AUTH_URL! || "http://localhost:3000",
  secret: process.env.BETTER_AUTH_SECRET! || "super-secret-key",
   trustedOrigins: [
    "http://localhost:3001",
    "http://localhost:3000", 
  ],
  emailAndPassword:{
    enabled: true
  },
  database: drizzleAdapter(db,{
    provider: "pg",
    schema:{schema, ...authSchema}
    
  }),
  plugins: [admin()],
});