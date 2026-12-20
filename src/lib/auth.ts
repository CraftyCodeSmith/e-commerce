import { db } from "@/db/client";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { admin } from "better-auth/plugins";
import { eq } from "drizzle-orm";
import * as schema from "@/db/schema";
import * as authSchema from "@/db/auth-schema";
import { user } from "@/db/auth-schema";
import { enqueueEmailJob } from "@/lib/email-jobs";
import { upsertEmailDelivery } from "@/lib/email-deliveries";

const isProduction = process.env.NODE_ENV === "production";

const secret = process.env.BETTER_AUTH_SECRET;
const baseURL = process.env.BETTER_AUTH_URL;
const appOrigin = process.env.NEXT_PUBLIC_BETTER_AUTH_URL;

if (isProduction) {
  if (!secret) throw new Error("Missing BETTER_AUTH_SECRET in production");
  if (!baseURL) throw new Error("Missing BETTER_AUTH_URL in production");
  if (!process.env.GOOGLE_CLIENT_ID || !process.env.GOOGLE_CLIENT_SECRET) {
    throw new Error("Missing Google OAuth credentials in production");
  }
}

const googleConfigured = Boolean(
  process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET,
);

const trustedOrigins = [baseURL, appOrigin, "http://localhost:3000"].filter(
  (origin): origin is string => Boolean(origin),
);

const trustedProxies = (process.env.TRUSTED_PROXIES ?? "")
  .split(",")
  .map((proxy) => proxy.trim())
  .filter(Boolean);

export const auth = betterAuth({
  baseURL: baseURL ?? "http://localhost:3000",
  secret: secret!,
  trustedOrigins,
  advanced: {
    ipAddress: {
      ipAddressHeaders: ["x-forwarded-for"],
      trustedProxies,
    },
  },
  socialProviders: {
    ...(googleConfigured
      ? {
          google: {
            clientId: process.env.GOOGLE_CLIENT_ID!,
            clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
          },
        }
      : {}),
  },
  emailVerification: {
    sendOnSignUp: true,
    sendOnSignIn: false,
    autoSignInAfterVerification: true,
    expiresIn: 3600,
    sendVerificationEmail: async (data) => {
      const { user } = data;
      const baseURL = process.env.BETTER_AUTH_URL ?? "http://localhost:3001";
      const callbackURL = encodeURIComponent("/account");
      const url = `${baseURL}/api/auth/verify-email?token=${data.token}&callbackURL=${callbackURL}`;

      const job = await enqueueEmailJob({
        template: "verify-email",
        to: user.email,
        name: user.name,
        url: url,
      });
      await upsertEmailDelivery({
        jobId: job.id!,
        template: "verify-email",
        recipient: user.email,
        status: "queued",
        attemptsMade: 0,
        maxAttempts: 3,
      });
    },
  },
  emailAndPassword: {
    enabled: true,
    requireEmailVerification: false,
    resetPasswordTokenExpiresIn: 3600,
    revokeSessionsOnPasswordReset: true,
    sendResetPassword: async (data) => {
      const { user } = data;
      const job = await enqueueEmailJob({
        template: "password-reset",
        to: user.email,
        name: user.name,
        url: data.url,
      });
      await upsertEmailDelivery({
        jobId: job.id!,
        template: "password-reset",
        recipient: user.email,
        status: "queued",
        attemptsMade: 0,
        maxAttempts: 3,
      });
    },
    onPasswordReset: async ({ user: userRecord }) => {
      if (!userRecord.emailVerified) {
        await db
          .update(user)
          .set({ emailVerified: true })
          .where(eq(user.id, userRecord.id));
      }
      await enqueueEmailJob({
        template: "password-changed",
        to: userRecord.email,
        name: userRecord.name,
      });
    },
  },
  account: {
    accountLinking: {
      enabled: true,
      trustedProviders: [],
    },
  },
  database: drizzleAdapter(db, {
    provider: "pg",
    schema: { schema, ...authSchema },
  }),
  plugins: [admin()],
});
