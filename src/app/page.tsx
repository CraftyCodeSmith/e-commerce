"use client"

import Link from "next/link"

import { useQuery } from "@tanstack/react-query"

import { ProductCard } from "@/components/product-card"
import { Button } from "@/components/ui/button"
import type { ProductList } from "@/features/catalog/schemas"

async function fetchFeatured() {
  const res = await fetch("/api/catalog?limit=8&sort=newest", {
    cache: "no-store",
  })
  if (!res.ok) throw new Error("Failed to load featured products")
  return res.json()
}

export default function Home() {
  const { data, isPending, error } = useQuery({
    queryKey: ["catalog", "featured"],
    queryFn: fetchFeatured,
  })

  const products = (data as ProductList | undefined)?.products ?? []

  return (
    <div className="flex flex-col flex-1 bg-zinc-50 dark:bg-black">
      <section className="mx-auto w-full max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <h1 className="text-4xl font-semibold tracking-tight text-zinc-900 dark:text-white sm:text-5xl">
            Find the products you&apos;re looking for
          </h1>
          <p className="mt-4 text-lg text-zinc-600 dark:text-zinc-400">
            Browse our catalog, compare prices, and add items to your cart.
            Your cart is saved as you shop.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/catalog">
              <Button size="lg">Browse the catalog</Button>
            </Link>
          </div>
        </div>
      </section>

      <section className="mx-auto w-full max-w-7xl px-4 pb-16 sm:px-6 lg:px-8">
        <div className="mb-6 flex items-center justify-between">
          <h2 className="text-xl font-semibold text-zinc-900 dark:text-white">
            Featured products
          </h2>
          <Link
            href="/catalog"
            className="text-sm font-medium text-primary underline-offset-4 hover:underline"
          >
            View all →
          </Link>
        </div>

        {isPending && (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {Array.from({ length: 8 }).map((_, i) => (
              <div
                key={i}
                className="h-80 animate-pulse rounded-xl bg-zinc-200 dark:bg-zinc-900"
              />
            ))}
          </div>
        )}

        {error && (
          <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-300">
            Could not load featured products. Please try again.
          </div>
        )}

        {!isPending && !error && products.length > 0 && (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {products.map((product) => (
              <ProductCard key={product.skuId} product={product} />
            ))}
          </div>
        )}

        {!isPending && !error && products.length === 0 && (
          <p className="text-zinc-500 dark:text-zinc-400">
            No products available yet.
          </p>
        )}
      </section>
    </div>
  )
}
