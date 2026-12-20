import { NextResponse, type NextRequest } from "next/server";
import { auth } from "@/lib/auth";
import { getSafeCallbackPath, isAdmin } from "@/lib/auth-guards";

const PROTECTED_PREFIXES = [
  "/account",
  "/admin",
  "/checkout",
  "/orders",
] as const;

function isProtected(pathname: string): boolean {
  return PROTECTED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
}

function isAdminArea(pathname: string): boolean {
  return pathname === "/admin" || pathname.startsWith("/admin/");
}

export async function proxy(request: NextRequest) {
  const { pathname, searchParams } = request.nextUrl;
  const isLogin = pathname === "/login";

  if (!isLogin && !isProtected(pathname)) {
    return NextResponse.next();
  }

  const session = await auth.api.getSession({ headers: request.headers });

  if (isLogin) {
    if (session) {
      const target =
        getSafeCallbackPath(searchParams.get("callbackUrl")) ??
        (isAdmin(session.user) ? "/admin" : "/");
      return NextResponse.redirect(new URL(target, request.url));
    }
    return NextResponse.next();
  }

  if (!session) {
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set(
      "callbackUrl",
      `${pathname}${request.nextUrl.search}`
    );
    return NextResponse.redirect(loginUrl);
  }

  if (isAdminArea(pathname) && !isAdmin(session.user)) {
    return NextResponse.redirect(new URL("/account", request.url));
  }

  if (
    pathname === "/checkout" || pathname.startsWith("/checkout/")
  ) {
    if (!session.user.emailVerified) {
      const accountUrl = new URL("/account", request.url);
      accountUrl.searchParams.set("unverified", "1");
      return NextResponse.redirect(accountUrl);
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/login",
    "/account/:path*",
    "/admin/:path*",
    "/checkout/:path*",
    "/orders/:path*",
  ],
};