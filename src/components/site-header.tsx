"use client"

import Link from "next/link"

import { useQuery } from "@tanstack/react-query"

import { authClient } from "@/lib/auth-client"
import { Button } from "@/components/ui/button"

async function fetchCart() {
  const res = await fetch("/api/cart", { cache: "no-store" })
  if (!res.ok) throw new Error("Failed to load cart")
  return res.json()
}

export function SiteHeader() {
  const { data: cart } = useQuery({
    queryKey: ["cart"],
    queryFn: fetchCart,
    staleTime: 5_000,
  })

  const count =
    cart?.items?.reduce((sum: number, item: { qty: number }) => sum + item.qty, 0) ?? 0

  const { data: session } = authClient.useSession()

  return (
    <header className="sticky top-0 z-40 border-b border-zinc-200 bg-white/80 backdrop-blur dark:border-zinc-800 dark:bg-zinc-950/80">
      <div className="mx-auto flex h-16 max-w-7xl items-center gap-4 px-4 sm:px-6 lg:px-8">
        <Link href="/" className="text-lg font-semibold text-zinc-900 dark:text-zinc-50">
          Shop
        </Link>

        <nav className="flex items-center gap-4">
          <Link
            href="/"
            className="text-sm text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-50"
          >
            Home
          </Link>
          <Link
            href="/catalog"
            className="text-sm text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-50"
          >
            Catalog
          </Link>
          <Link
            href="/cart"
            className="flex items-center gap-1.5 text-sm text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-50"
          >
            Cart
            {count > 0 && (
              <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1.5 text-xs font-medium text-primary-foreground">
                {count}
              </span>
            )}
          </Link>
        </nav>

        <div className="ml-auto flex items-center gap-2">
          {session ? (
            <>
              <Link href="/account">
                <Button variant="ghost" size="sm">
                  Account
                </Button>
              </Link>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => authClient.signOut()}
              >
                Sign out
              </Button>
            </>
          ) : (
            <>
              <Link href="/login">
                <Button variant="ghost" size="sm">
                  Sign in
                </Button>
              </Link>
              <Link href="/signup">
                <Button size="sm">Sign up</Button>
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  )
}
