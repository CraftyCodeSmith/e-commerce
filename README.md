This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.

## Authentication

This app uses [Better Auth](https://www.better-auth.com) with email/password, Google OAuth, email verification, and password reset. Auth emails are sent through a [BullMQ](https://docs.bullmq.io) email queue consumed by a dedicated worker (`src/worker.ts`) using [Brevo](https://www.brevo.com). Terminal failures are dead-lettered to the `email-queue-dlq` Redis queue and persisted in Postgres (`email_deliveries`, `email_dlq_entries`) for audit and replay.

### Environment variables

Add the following to `.env` (see `.env.example`):

| Variable | Purpose |
|---|---|
| `BETTER_AUTH_SECRET` | Required. Signing/encryption secret (`openssl rand -base64 32`). |
| `BETTER_AUTH_URL` | Required. Public base URL of the app, e.g. `https://app.example.com`. |
| `NEXT_PUBLIC_BETTER_AUTH_URL` | URL the browser auth client uses. |
| `NEXT_PUBLIC_GOOGLE_CLIENT_ID` | Google OAuth client ID (shows the Google sign-in button when set). |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | Google OAuth credentials. Required in production. |
| `BREVO_API_KEY` / `BREVO_SENDER_EMAIL` / `BREVO_SENDER_NAME` | Brevo SMTP sender configuration. |
| `TRUSTED_PROXIES` | Comma-separated proxy IPs/CIDRs when behind a reverse proxy. |

Google redirect URI (configure in Google Cloud Console):

```
${BETTER_AUTH_URL}/api/auth/callback/google
```

### Running the worker

The email worker is a separate process/container (ADR-001):

```bash
npx tsx src/worker.ts
```

Run it alongside `next dev` in production-like setups. It consumes `email-queue`, retries Brevo failures with exponential backoff, dead-letters exhausted jobs to `email-queue-dlq`, and handles `SIGTERM`/`SIGINT` gracefully.

### Database

Auth tables and the email delivery/DLQ tables are managed by Drizzle:

```bash
npx drizzle-kit migrate
```

### Behavior

- Sign up creates an unverified account and signs the user in immediately. A verification email is queued; checkout and other sensitive actions require `emailVerified`.
- Unverified local accounts cannot be linked to Google. Users must verify or reset their email first.
- Password reset works for Google-only accounts (sets a password) and marks email/password accounts as verified on success.
- Signup, password reset, and resend verification are rate-limited per IP and per email with `429` + `Retry-After`.
