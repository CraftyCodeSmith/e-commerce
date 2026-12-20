export type AuthUser = {
  role?: string | null;
  emailVerified?: boolean;
};

export function isAdmin(user: AuthUser | null | undefined): boolean {
  return user?.role === "admin";
}

export function getSafeCallbackPath(
  callbackUrl: string | null | undefined
): string | null {
  if (!callbackUrl) return null;
  if (!callbackUrl.startsWith("/")) return null;
  if (callbackUrl.startsWith("//") || callbackUrl.startsWith("/\\")) return null;
  if (callbackUrl.startsWith("/login") || callbackUrl.startsWith("/api")) {
    return null;
  }
  return callbackUrl;
}