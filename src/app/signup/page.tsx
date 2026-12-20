import { Suspense } from "react";

import { SignupForm } from "@/features/auth/signup-form";

export const metadata = {
  title: "Create account",
};

export default function SignupPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-zinc-50 px-4 py-12 dark:bg-black">
      <div className="w-full max-w-md">
        <Suspense
          fallback={
            <div className="w-full rounded-xl border border-zinc-200 bg-white p-6 shadow-sm dark:border-zinc-800 dark:bg-zinc-950">
              <div className="h-8 w-32 animate-pulse rounded bg-zinc-200 dark:bg-zinc-800" />
              <div className="mt-6 h-11 w-full animate-pulse rounded bg-zinc-100 dark:bg-zinc-900" />
            </div>
          }
        >
          <SignupForm />
        </Suspense>
      </div>
    </main>
  );
}
