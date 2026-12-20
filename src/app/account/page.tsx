import { Suspense } from "react";
import { SignOutButton } from "@/components/SignOutButton";
import { ResendVerificationButton } from "@/components/ResendVerificationButton";
import { requireAuth } from "@/lib/auth-utils";

export default function AccountPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-zinc-50 px-4 py-12 dark:bg-black">
      <Suspense
        fallback={
          <div className="w-full max-w-md rounded-xl border border-zinc-200 bg-white p-6 shadow-sm sm:p-8 dark:border-zinc-800 dark:bg-zinc-950">
            <div className="h-8 w-32 animate-pulse rounded bg-zinc-200 dark:bg-zinc-800" />
            <div className="mt-4 h-4 w-3/4 animate-pulse rounded bg-zinc-100 dark:bg-zinc-900" />
          </div>
        }
      >
        <AccountContent />
      </Suspense>
    </main>
  );
}

async function AccountContent() {
  const session = await requireAuth();

  return (
    <div className="w-full max-w-md rounded-xl border border-zinc-200 bg-white p-6 shadow-sm sm:p-8 dark:border-zinc-800 dark:bg-zinc-950">
      <h1 className="text-2xl font-semibold tracking-tight">Account</h1>
      <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
        {session.user.email}
      </p>
      {!session.user.emailVerified && (
        <div className="mt-4 space-y-3">
          <p className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200">
            Your email is not verified. Some actions, like checkout, may be
            restricted until you verify your email.
          </p>
          <ResendVerificationButton email={session.user.email ?? ""} />
        </div>
      )}
      {(session.user as { role?: string | null }).role === "admin" && (
        <a
          href="/admin"
          className="mt-4 inline-block text-sm font-medium text-zinc-900 underline dark:text-zinc-50"
        >
          Admin dashboard
        </a>
      )}
      <div className="mt-6">
        <SignOutButton />
      </div>
    </div>
  );
}
