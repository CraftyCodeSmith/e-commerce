import { adminClient } from "better-auth/client/plugins"
import { createAuthClient } from "better-auth/react"

const publicUrl =
  typeof process.env.NEXT_PUBLIC_BETTER_AUTH_URL === "string"
    ? process.env.NEXT_PUBLIC_BETTER_AUTH_URL
    : "";

const appOrigin =
  typeof window !== "undefined" ? window.location.origin : "";

export const authClient = createAuthClient({
  baseURL: publicUrl && publicUrl !== appOrigin ? publicUrl : undefined,
  plugins: [adminClient()]
})
