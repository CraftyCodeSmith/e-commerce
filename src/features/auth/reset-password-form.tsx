"use client"

import { useRouter } from "next/navigation"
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

const resetPasswordSchema = z.object({
  newPassword: z.string().min(8, "Password must be at least 8 characters."),
  confirmPassword: z.string(),
}).refine((data) => data.newPassword === data.confirmPassword, {
  message: "Passwords do not match.",
  path: ["confirmPassword"],
})

export type ResetPasswordFormValues = z.infer<typeof resetPasswordSchema>

interface ResetPasswordFormProps {
  token?: string
}

export function ResetPasswordForm({ token }: ResetPasswordFormProps) {
  const router = useRouter()
  const { toast } = useToast()
  const form = useForm<ResetPasswordFormValues>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { newPassword: "", confirmPassword: "" },
  })

  async function onSubmit(values: ResetPasswordFormValues) {
    if (!token) {
      toast({
        description:
          "Missing reset token. Please request a new password reset link.",
      })
      return
    }

    const { error: resetError } = await authClient.resetPassword({
      newPassword: values.newPassword,
      token,
    })

    if (resetError) {
      const status = resetError.status
      if (status === 429) {
        toast({
          description:
            resetError.message ?? "Too many requests. Please try again later.",
        })
      } else if (status === 400) {
        toast({
          description:
            resetError.message ??
            "Invalid or expired password reset token. Please request a new link.",
        })
      } else if (status === undefined || status >= 500) {
        toast({ description: "Something went wrong. Please try again." })
      } else {
        toast({ description: "Unable to reset your password. Please try again." })
      }
      return
    }

    toast({ title: "Password changed", description: "You can now sign in with your new password." })
    router.push("/login?reset=1")
    router.refresh()
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Reset password</CardTitle>
        <CardDescription>Set a new password for your account.</CardDescription>
      </CardHeader>
      <CardContent>
        <form
          onSubmit={form.handleSubmit(onSubmit)}
          className="flex flex-col gap-4"
        >
          <div className="flex flex-col gap-2">
            <Label htmlFor="newPassword">New password</Label>
            <Input
              id="newPassword"
              {...form.register("newPassword")}
              autoComplete="new-password"
              disabled={form.formState.isSubmitting}
              placeholder="••••••••"
            />
            {form.formState.errors.newPassword && (
              <p className="text-sm text-red-500">{form.formState.errors.newPassword.message}</p>
            )}
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="confirmPassword">Confirm new password</Label>
            <Input
              id="confirmPassword"
              {...form.register("confirmPassword")}
              autoComplete="new-password"
              disabled={form.formState.isSubmitting}
              placeholder="••••••••"
            />
            {form.formState.errors.confirmPassword && (
              <p className="text-sm text-red-500">{form.formState.errors.confirmPassword.message}</p>
            )}
          </div>
          <Button
            type="submit"
            disabled={form.formState.isSubmitting}
            className="w-full"
          >
            {form.formState.isSubmitting ? "Resetting..." : "Reset password"}
          </Button>
        </form>
      </CardContent>
      <CardFooter>
        Need a reset link?{" "}
        <a
          href="/forgot-password"
          className="text-sm font-medium text-zinc-900 underline dark:text-zinc-50"
        >
          Request one
        </a>
      </CardFooter>
    </Card>
  )
}
