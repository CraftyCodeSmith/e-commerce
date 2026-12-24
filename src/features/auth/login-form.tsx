"use client"

import { useState } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { z } from "zod"
import { authClient } from "@/lib/auth-client"
import { getSafeCallbackPath, isAdmin } from "@/lib/auth-guards"
import { mergeGuestCartOnLogin } from "@/features/cart/actions"
import { resendVerificationAction } from "@/features/auth/actions"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { useToast } from "@/components/ui/use-toast"

const GOOGLE_ENABLED = Boolean(process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID)

export const loginSchema = z.object({
  email: z.string().email("Invalid email address."),
  password: z.string().min(1, "Password is required."),
})

export type LoginFormValues = z.infer<typeof loginSchema>

function redirectTarget(
  user: { role?: string | null },
  callbackUrl: string | null
): string {
  return getSafeCallbackPath(callbackUrl) ?? (isAdmin(user) ? "/admin" : "/")
}

function mapOAuthError(error: string | null): string | null {
  if (!error) return null
  const code = error.toLowerCase().replace(/[^a-z0-9]+/g, "_")
  if (code === "redirect_uri_mismatch" || code.includes("redirect_uri")) {
    return "Google sign-in is misconfigured. Please contact support."
  }
  if (code === "access_denied") {
    return "You cancelled the Google sign-in. Please try again."
  }
  if (
    code === "account_not_linked" ||
    code === "unable_to_link_account"
  ) {
    return "This Google account is not linked to a verified local account. Verify your email or reset your password, then sign in with Google again."
  }
  if (code === "email_not_verified") {
    return "Please verify your email before signing in with Google."
  }
  return "Google sign-in failed. Please try again."
}

export function LoginForm() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const { toast } = useToast()
  const callbackUrl = searchParams.get("callbackUrl")
  const oauthError = searchParams.get("error")
  const verified = searchParams.get("verified")
  const reset = searchParams.get("reset")
  const [unverified, setUnverified] = useState<{
    email: string
    name: string
    target: string
  } | null>(null)
  const form = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "" },
  })

  const oauthErrorMessage = mapOAuthError(oauthError)

  async function onSubmit(values: LoginFormValues) {
    const { data, error: signInError } =
      await authClient.signIn.email({
        email: values.email.trim(),
        password: values.password,
      })

    if (signInError) {
      const status = signInError.status
      if (status === 429 || status === 423) {
        toast({
          description:
            signInError.message ??
            "Too many sign-in attempts. Please try again later.",
        })
      } else if (status === undefined || status >= 500) {
        toast({ description: "Something went wrong. Please try again." })
      } else {
        toast({ description: "Invalid email or password." })
      }
      return
    }

    if (!data?.user) {
      toast({ description: "Invalid email or password." })
      return
    }

    if (!data.user.emailVerified) {
      setUnverified({
        email: data.user.email,
        name: data.user.name,
        target: redirectTarget(data.user, callbackUrl),
      })
      return
    }

    await mergeGuestCartOnLogin()
    router.push(redirectTarget(data.user, callbackUrl))
    router.refresh()
  }

  async function handleGoogleSignIn() {
    try {
      await authClient.signIn.social({
        provider: "google",
        callbackURL: "/account",
        errorCallbackURL: "/login",
      })
    } catch {
      toast({ description: "Google sign-in failed. Please try again." })
    }
  }

  if (oauthErrorMessage) {
    toast({ description: oauthErrorMessage })
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Sign in</CardTitle>
        <CardDescription>
          Enter your email and password to access your account.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {verified === "1" && (
          <div
            role="status"
            className="mb-6 rounded-lg border border-emerald-300 bg-emerald-50 p-4 text-sm text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-200"
          >
            <p className="font-medium">Email verified</p>
            <p className="mt-1">Your email is now verified. You can access your account.</p>
          </div>
        )}
        {reset === "1" && (
          <div
            role="status"
            className="mb-6 rounded-lg border border-emerald-300 bg-emerald-50 p-4 text-sm text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-200"
          >
            <p className="font-medium">Password changed</p>
            <p className="mt-1">Your password has been changed. Please sign in with your new password.</p>
          </div>
        )}
        {GOOGLE_ENABLED && (
          <div className="mb-6">
            <Button
              type="button"
              onClick={handleGoogleSignIn}
              disabled={form.formState.isSubmitting}
              className="w-full"
            >
              {form.formState.isSubmitting ? "Signing in..." : "Sign in with Google"}
            </Button>
            <p className="mt-2 text-xs text-zinc-500 dark:text-zinc-400">
              Or continue with email below
            </p>
          </div>
        )}
        {!GOOGLE_ENABLED && (
          <p className="mb-6 text-xs text-zinc-500 dark:text-zinc-400">
            Sign in with Google is not configured.
          </p>
        )}
        {unverified && (
          <div
            role="status"
            className="mb-6 rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200"
          >
            <p className="font-medium">Email not verified</p>
            <p className="mt-1">
              {unverified.email} is not verified yet. You can still access your account, but some actions like checkout may be restricted.
            </p>
            <button
              type="button"
              onClick={async () => {
                await mergeGuestCartOnLogin()
                router.push(unverified.target)
                router.refresh()
              }}
              className="mt-3 rounded-md bg-amber-900 px-3 py-2 text-sm font-medium text-white transition-colors hover:bg-amber-800"
            >
              Continue
            </button>
              <button
                type="button"
                onClick={async () => {
                  try {
                    const result = await resendVerificationAction()
                    if (result.ok) {
                      setUnverified((prev) =>
                        prev ? { ...prev, target: prev.target } : null,
                      )
                      toast({ description: "Verification email resent." })
                    } else if (result.retryAfterSeconds) {
                      toast({
                        description:
                          "Too many resend requests. Please try again later.",
                      })
                    } else {
                      toast({
                        description:
                          result.error ?? "Unable to resend verification email.",
                      })
                    }
                  } catch {
                    toast({
                      description: "Unable to resend verification email.",
                    })
                  }
                }}
              className="mt-3 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm font-medium text-amber-900 transition-colors hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200 dark:hover:bg-amber-900"
            >
              Resend verification email
            </button>
          </div>
        )}

        <form
          onSubmit={form.handleSubmit(onSubmit)}
          className="flex flex-col gap-4"
        >
          <div className="flex flex-col gap-2">
            <Label htmlFor="email">Email</Label>
            <Input
              id="email"
              {...form.register("email")}
              autoComplete="email"
              disabled={form.formState.isSubmitting}
              placeholder="you@example.com"
            />
            {form.formState.errors.email && (
              <p className="text-sm text-red-500">{form.formState.errors.email.message}</p>
            )}
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="password">Password</Label>
            <Input
              id="password"
              {...form.register("password")}
              autoComplete="current-password"
              disabled={form.formState.isSubmitting}
            />
            {form.formState.errors.password && (
              <p className="text-sm text-red-500">{form.formState.errors.password.message}</p>
            )}
          </div>
          <Button type="submit" disabled={form.formState.isSubmitting} className="w-full">
            {form.formState.isSubmitting ? "Signing in..." : "Sign in"}
          </Button>
        </form>

        <p className="mt-4 text-sm text-center">
          Forgot your password?{" "}
          <a
            href="/forgot-password"
            className="font-medium text-zinc-900 underline dark:text-zinc-50"
          >
            Reset password
          </a>
        </p>
        <p className="mt-2 text-sm text-center">
          Need an account?{" "}
          <a
            href="/signup"
            className="font-medium text-zinc-900 underline dark:text-zinc-50"
          >
            Create account
          </a>
        </p>
      </CardContent>
    </Card>
  )
}
