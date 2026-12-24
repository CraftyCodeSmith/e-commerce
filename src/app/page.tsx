import Link from "next/link"

import { listProducts } from "@/features/catalog/repositories"
import { productImageUrl } from "@/features/catalog/images"
import { ProductCard } from "@/components/product-card"
import { Button } from "@/components/ui/button"

export default async function Home() {
  const { products } = await listProducts({ sort: "newest", page: 1, limit: 8 })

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

        {products.length > 0 && (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {products.map((product) => (
              <ProductCard
                key={product.skuId}
                product={product}
                imageUrl={productImageUrl(product.imageS3Key)}
              />
            ))}
          </div>
        )}

        {products.length === 0 && (
          <p className="text-zinc-500 dark:text-zinc-400">
            No products available yet.
          </p>
        )}
      </section>
    </div>
  )
}
