"use client"

import { useState } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import { z } from "zod"
import { authClient } from "@/lib/auth-client"
import { getSafeCallbackPath, isAdmin } from "@/lib/auth-guards"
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

export function LoginForm() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const callbackUrl = searchParams.get("callbackUrl")
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [unverified, setUnverified] = useState<{
    email: string
    name: string
    target: string
  } | null>(null)
  const [loading, setLoading] = useState(false)

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    setUnverified(null)

    setLoading(true)
    try {
      const { data, error: signInError } =
        await authClient.signIn.email({
          email: email.trim(),
          password,
        })

      if (signInError) {
        const status = signInError.status
        if (status === 429 || status === 423) {
          setError(
            signInError.message ??
              "Too many sign-in attempts. Please try again later."
          )
        } else if (status === undefined) {
          setError("Something went wrong. Please try again.")
        } else if (status >= 500) {
          setError("Something went wrong. Please try again.")
        } else {
          setError("Invalid email or password.")
        }
        return
      }

      if (!data?.user) {
        setError("Invalid email or password.")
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

      router.push(redirectTarget(data.user, callbackUrl))
      router.refresh()
    } catch {
      setError("Something went wrong. Please try again.")
    } finally {
      setLoading(false)
    }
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
        {unverified && (
          <div
            role="status"
            className="mb-6 rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200"
          >
            <p className="font-medium">Email not verified</p>
            <p className="mt-1">
              {unverified.email} is not verified yet. You can still access your
              account, but some actions like checkout may be restricted.
            </p>
            <button
              type="button"
              onClick={() => {
                router.push(unverified.target)
                router.refresh()
              }}
              className="mt-3 rounded-md bg-amber-900 px-3 py-2 text-sm font-medium text-white transition-colors hover:bg-amber-800"
            >
              Continue
            </button>
          </div>
        )}

        {error && (
          <p
            role="alert"
            className="mb-4 rounded-md bg-red-50 p-3 text-sm text-red-800 dark:bg-red-950 dark:text-red-200"
          >
            {error}
          </p>
        )}

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            <Label htmlFor="email">Email</Label>
            <Input
              id="email"
              name="email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              disabled={loading}
              placeholder="you@example.com"
            />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="password">Password</Label>
            <Input
              id="password"
              name="password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              disabled={loading}
            />
          </div>
          <Button type="submit" disabled={loading} className="w-full">
            {loading ? "Signing in..." : "Sign in"}
          </Button>
        </form>
      </CardContent>
    </Card>
  )
}
