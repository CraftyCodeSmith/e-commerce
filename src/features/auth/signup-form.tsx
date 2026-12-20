"use client"

import { useRouter, useSearchParams } from "next/navigation"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { z } from "zod"
import { authClient } from "@/lib/auth-client"
import { getSafeCallbackPath } from "@/lib/auth-guards"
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

const signupSchema = z.object({
  name: z.string().min(2, "Name must be at least 2 characters.").max(100),
  email: z.string().email("Invalid email address."),
  password: z.string().min(8, "Password must be at least 8 characters."),
  confirmPassword: z.string(),
}).refine((data) => data.password === data.confirmPassword, {
  message: "Passwords do not match.",
  path: ["confirmPassword"],
})

export type SignupFormValues = z.infer<typeof signupSchema>

export function SignupForm() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const { toast } = useToast()
  const callbackUrl = getSafeCallbackPath(searchParams.get("callbackUrl")) ?? "/account"
  const form = useForm<SignupFormValues>({
    resolver: zodResolver(signupSchema),
    defaultValues: {
      name: "",
      email: "",
      password: "",
      confirmPassword: "",
    },
  })

  async function onSubmit(values: SignupFormValues) {
    const { data, error: signUpError } = await authClient.signUp.email({
      name: values.name.trim(),
      email: values.email.trim(),
      password: values.password,
      callbackURL: callbackUrl,
    })

    if (signUpError) {
      const status = signUpError.status
      if (status === 429) {
        toast({
          description: signUpError.message ?? "Too many requests. Please try again later.",
        })
      } else if (status === 409) {
        toast({ description: "An account with this email already exists." })
      } else if (status === undefined || status >= 500) {
        toast({ description: "Something went wrong. Please try again." })
      } else {
        toast({ description: "Unable to create account. Please try again." })
      }
      return
    }

    if (!data?.user) {
      toast({ description: "Unable to create account. Please try again." })
      return
    }

    router.push(callbackUrl)
    router.refresh()
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Create account</CardTitle>
        <CardDescription>
          Sign up with your email address. You can sign in right away; some actions like checkout require a verified email.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form
          onSubmit={form.handleSubmit(onSubmit)}
          className="flex flex-col gap-4"
        >
          <div className="flex flex-col gap-2">
            <Label htmlFor="name">Full name</Label>
            <Input
              id="name"
              {...form.register("name")}
              autoComplete="name"
              disabled={form.formState.isSubmitting}
              placeholder="Ada Lovelace"
            />
            {form.formState.errors.name && (
              <p className="text-sm text-red-500">{form.formState.errors.name.message}</p>
            )}
          </div>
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
              autoComplete="new-password"
              disabled={form.formState.isSubmitting}
              placeholder="••••••••"
            />
            {form.formState.errors.password && (
              <p className="text-sm text-red-500">{form.formState.errors.password.message}</p>
            )}
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="confirmPassword">Confirm password</Label>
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
            {form.formState.isSubmitting ? "Creating account..." : "Create account"}
          </Button>
        </form>
      </CardContent>
      <CardFooter>
        Already have an account?{" "}
        <a
          href="/login"
          className="text-sm font-medium text-zinc-900 underline dark:text-zinc-50"
        >
          Sign in
        </a>
      </CardFooter>
    </Card>
  )
}
