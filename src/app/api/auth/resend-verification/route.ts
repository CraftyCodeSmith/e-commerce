import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { createEmailVerificationToken } from "better-auth/api";
import { checkAuthRateLimit } from "@/lib/ratelimit";
import { getClientIP } from "@/lib/ip";
import { enqueueEmailJob } from "@/lib/email-jobs";
import { upsertEmailDelivery } from "@/lib/email-deliveries";

export async function POST() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) {
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  }

  const user = session.user;
  if (user.emailVerified) {
    return NextResponse.json({ status: true, alreadyVerified: true });
  }

  const ip = getClientIP(await headers());
  const rejection = await checkAuthRateLimit({
    kind: "resendVerification",
    ipIdentifier: `ip:${ip ?? "unknown"}`,
    emailIdentifier: `email:${user.email}`,
  });

  if (!rejection.allowed) {
    return NextResponse.json(
      { message: "Too many requests. Please try again later." },
      { status: 429, headers: { "Retry-After": String(rejection.retryAfterSeconds) } },
    );
  }

  const secret = process.env.BETTER_AUTH_SECRET;
  if (!secret) {
    return NextResponse.json(
      { message: "Verification emails are not configured." },
      { status: 500 },
    );
  }

  const token = await createEmailVerificationToken(
    secret,
    user.email,
    void 0,
    3600,
    { userId: user.id },
  );

  const baseURL = process.env.BETTER_AUTH_URL ?? "http://localhost:3000";
  const url = `${baseURL}/api/auth/verify-email?token=${token}&callbackURL=${encodeURIComponent(
  "/account?resent=1",
)}`;
  const job = await enqueueEmailJob({
    template: "verify-email",
    to: user.email,
    name: user.name,
    url,
  });

  await upsertEmailDelivery({
    jobId: job.id!,
    template: "verify-email",
    recipient: user.email,
    status: "queued",
    attemptsMade: 0,
    maxAttempts: 3,
  });

  return NextResponse.json({ status: true });
}
