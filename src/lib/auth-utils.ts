import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { isAdmin } from "@/lib/auth-guards";

export { getSafeCallbackPath, isAdmin } from "@/lib/auth-guards";
export type { AuthUser } from "@/lib/auth-guards";

export type AuthSession = NonNullable<
  Awaited<ReturnType<typeof auth.api.getSession>>
>;

export async function getSession(): Promise<AuthSession | null> {
  return auth.api.getSession({ headers: await headers() });
}

export async function getServerSession(): Promise<AuthSession | null> {
  return getSession();
}

export async function requireAuth(
  session?: AuthSession | null
): Promise<AuthSession> {
  const current = session ?? (await getSession());
  if (!current) redirect("/login");
  return current;
}

export async function requireServerAuth(
  session?: AuthSession | null
): Promise<AuthSession> {
  const current = session ?? (await getServerSession());
  if (!current) redirect("/login");
  return current;
}

export async function requireAdmin(
  session?: AuthSession | null
): Promise<AuthSession> {
  const current = session ?? (await getSession());
  if (!current) redirect("/login");
  if (!isAdmin(current.user)) redirect("/account");
  return current;
}