"use server"

import { headers } from "next/headers"

import { createEmailVerificationToken } from "better-auth/api"
import { checkAuthRateLimit } from "@/lib/ratelimit"
import { getClientIP } from "@/lib/ip"
import { enqueueEmailJob } from "@/lib/email-jobs"
import { upsertEmailDelivery } from "@/lib/email-deliveries"
import { getServerSession } from "@/lib/auth-utils"

export type ResendVerificationResult =
  | { ok: true; alreadyVerified?: boolean }
  | {
      ok: false
      error: string
      retryAfterSeconds?: number
    }

export async function resendVerificationAction(): Promise<ResendVerificationResult> {
  const session = await getServerSession()
  if (!session) {
    return { ok: false, error: "Unauthorized" }
  }

  const user = session.user
  if (user.emailVerified) {
    return { ok: true, alreadyVerified: true }
  }

  const ip = getClientIP(await headers())
  const rejection = await checkAuthRateLimit({
    kind: "resendVerification",
    ipIdentifier: `ip:${ip ?? "unknown"}`,
    emailIdentifier: `email:${user.email}`,
  })

  if (!rejection.allowed) {
    return {
      ok: false,
      error: "Too many resend requests. Please try again later.",
      retryAfterSeconds: rejection.retryAfterSeconds,
    }
  }

  const secret = process.env.BETTER_AUTH_SECRET
  if (!secret) {
    return {
      ok: false,
      error: "Verification emails are not configured.",
    }
  }

  const token = await createEmailVerificationToken(
    secret,
    user.email,
    void 0,
    3600,
    { userId: user.id },
  )

  const baseURL = process.env.BETTER_AUTH_URL ?? "http://localhost:3000"
  const url = `${baseURL}/api/auth/verify-email?token=${token}&callbackURL=${encodeURIComponent(
    "/account?resent=1",
  )}`
  const job = await enqueueEmailJob({
    template: "verify-email",
    to: user.email,
    name: user.name,
    url,
  })

  await upsertEmailDelivery({
    jobId: job.id!,
    template: "verify-email",
    recipient: user.email,
    status: "queued",
    attemptsMade: 0,
    maxAttempts: 3,
  })

  return { ok: true }
}
