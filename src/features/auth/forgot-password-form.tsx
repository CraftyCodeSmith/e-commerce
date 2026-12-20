"use client"

import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { z } from "zod"
import { authClient } from "@/lib/auth-client"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { useToast } from "@/components/ui/use-toast"

const forgotPasswordSchema = z.object({
  email: z.string().email("Invalid email address."),
})

export type ForgotPasswordFormValues = z.infer<typeof forgotPasswordSchema>

export function ForgotPasswordForm() {
  const { toast } = useToast()
  const form = useForm<ForgotPasswordFormValues>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: "" },
  })

  async function onSubmit(values: ForgotPasswordFormValues) {
    const { error: resetError } = await authClient.requestPasswordReset({
      email: values.email.trim(),
      redirectTo: "/reset-password",
    })

    if (resetError) {
      const status = resetError.status
      if (status === 429) {
        toast({
          description:
            resetError.message ?? "Too many requests. Please try again later.",
        })
      } else if (status === undefined || status >= 500) {
        toast({ description: "Something went wrong. Please try again." })
      } else {
        toast({ description: "Unable to process your request. Please try again." })
      }
      return
    }

    form.reset()
    toast({
      title: "Check your email",
      description:
        "If an account exists for " + values.email + ", you will receive a password reset link. If you do not see an email, check your spam folder or try again.",
    })
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Forgot password</CardTitle>
        <CardDescription>
          Enter your email and we will send you a link to reset your password.
        </CardDescription>
      </CardHeader>
      <CardContent>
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
          <Button
            type="submit"
            disabled={form.formState.isSubmitting}
            className="w-full"
          >
            {form.formState.isSubmitting ? "Sending..." : "Send reset email"}
          </Button>
        </form>

        <p className="mt-4 text-sm text-center">
          Remember your password?{" "}
          <a
            href="/login"
            className="font-medium text-zinc-900 underline dark:text-zinc-50"
          >
            Sign in
          </a>
        </p>
      </CardContent>
      <CardFooter>
        Need an account?{" "}
        <a
          href="/signup"
          className="text-sm font-medium text-zinc-900 underline dark:text-zinc-50"
        >
          Create account
        </a>
      </CardFooter>
    </Card>
  )
}
