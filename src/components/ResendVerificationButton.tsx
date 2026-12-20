"use client"

import { useState } from "react"
import { useToast } from "@/components/ui/use-toast"

export function ResendVerificationButton({ email }: { email: string }) {
  const { toast } = useToast()
  const [sending, setSending] = useState(false)

  async function handleResend() {
    setSending(true)
    try {
      const response = await fetch("/api/auth/resend-verification", {
        method: "POST",
      })
      if (response.status === 429) {
        toast({ description: "Too many resend requests. Please try again later." })
        return
      }
      if (!response.ok) {
        toast({ description: "Unable to resend verification email." })
        return
      }
      toast({ description: `Verification email sent to ${email}. Check your inbox.` })
    } catch {
      toast({ description: "Unable to resend verification email." })
    } finally {
      setSending(false)
    }
  }

  return (
    <button
      type="button"
      disabled={sending}
      onClick={handleResend}
      className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm font-medium text-amber-900 transition-colors disabled:opacity-50 disabled:pointer-events-none hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200 dark:hover:bg-amber-900"
    >
      {sending ? "Sending..." : "Resend verification email"}
    </button>
  )
}
