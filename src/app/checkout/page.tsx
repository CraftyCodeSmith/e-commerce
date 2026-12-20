import { Suspense } from "react";
import { SignOutButton } from "@/components/SignOutButton";
import { requireAuth } from "@/lib/auth-utils";

export default function CheckoutPage() {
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
        <CheckoutContent />
      </Suspense>
    </main>
  );
}

async function CheckoutContent() {
  const session = await requireAuth();

  return (
    <div className="w-full max-w-md rounded-xl border border-zinc-200 bg-white p-6 shadow-sm sm:p-8 dark:border-zinc-800 dark:bg-zinc-950">
      <h1 className="text-2xl font-semibold tracking-tight">Checkout</h1>
      <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
        Signed in as {session.user.email}
      </p>
      <p className="mt-4 text-sm text-zinc-600 dark:text-zinc-400">
        This page requires an authenticated session. Checkout logic is
        implemented separately.
      </p>
      <div className="mt-6">
        <SignOutButton />
      </div>
    </div>
  );
}