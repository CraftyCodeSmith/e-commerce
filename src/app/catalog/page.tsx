import Link from "next/link"

import { catalogQuerySchema } from "@/features/catalog/schemas"
import type { CatalogQuery } from "@/features/catalog/schemas"
import { listCategories, listProducts } from "@/features/catalog/repositories"
import { productImageUrl } from "@/features/catalog/images"
import { ProductCard } from "@/components/product-card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

const SORTS = [
  { value: "newest", label: "Newest" },
  { value: "price_asc", label: "Price: low to high" },
  { value: "price_desc", label: "Price: high to low" },
  { value: "title_asc", label: "Title: A-Z" },
] as const

function buildHref(query: CatalogQuery): string {
  const params = new URLSearchParams()
  params.set("sort", query.sort)
  params.set("page", String(query.page))
  params.set("limit", String(query.limit))
  if (query.category) params.set("category", query.category)
  if (query.search) params.set("search", query.search)
  return `/catalog?${params.toString()}`
}

export default async function CatalogPage({
  searchParams,
}: {
  searchParams: Promise<{ category?: string; search?: string; sort?: string; page?: string; limit?: string }>
}) {
  const params = await searchParams
  const parsed = catalogQuerySchema.safeParse({
    category: params.category,
    search: params.search,
    sort: params.sort,
    page: params.page,
    limit: params.limit,
  })
  const query: CatalogQuery = parsed.success
    ? parsed.data
    : { category: undefined, search: undefined, sort: "newest", page: 1, limit: 20 }

  const [categories, data] = await Promise.all([
    listCategories(),
    listProducts(query),
  ])

  const products = data.products
  const hasMore = data.hasMore

  return (
    <div className="flex flex-col flex-1 bg-zinc-50 dark:bg-black">
      <div className="flex-1 max-w-7xl mx-auto px-4 py-8 sm:px-6 lg:px-8">
        <div className="mb-8">
          <h1 className="text-2xl font-semibold text-zinc-900 dark:text-white">
            Catalog
          </h1>
          <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
            Search and filter products, then add them to your cart.
          </p>
        </div>

        <form action="" method="GET" className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="flex flex-col gap-1">
            <Label htmlFor="search">Search</Label>
            <Input
              id="search"
              defaultValue={query.search ?? ""}
              name="search"
              placeholder="Search products..."
            />
          </div>
          <div className="flex flex-col gap-1">
            <Label htmlFor="category">Category</Label>
            <select
              id="category"
              name="category"
              defaultValue={query.category ?? ""}
              className="h-10 w-full rounded-md border border-zinc-300 bg-white px-3 text-sm dark:border-zinc-700 dark:bg-zinc-950"
            >
              <option value="">All categories</option>
              {categories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-col gap-1">
            <Label htmlFor="sort">Sort</Label>
            <select
              id="sort"
              name="sort"
              defaultValue={query.sort}
              className="h-10 w-full rounded-md border border-zinc-300 bg-white px-3 text-sm dark:border-zinc-700 dark:bg-zinc-950"
            >
              {SORTS.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </select>
          </div>
          <div className="flex items-end">
            <Button type="submit">Filter</Button>
            <Link
              href="/catalog"
              className="mt-8 ml-2 text-xs text-zinc-500 dark:text-zinc-400 hover:underline"
            >
              Reset filters
            </Link>
          </div>
        </form>

        {products.length === 0 && (
          <div className="rounded-xl border border-zinc-200 bg-white p-10 text-center dark:border-zinc-800 dark:bg-zinc-950">
            <p className="text-zinc-600 dark:text-zinc-300">
              No products match your filters.
            </p>
          </div>
        )}

        {products.length > 0 && (
          <>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {products.map((product) => (
                <ProductCard
                  key={product.skuId}
                  product={product}
                  imageUrl={productImageUrl(product.imageS3Key)}
                />
              ))}
            </div>
            {hasMore && (
              <div className="mt-8 flex justify-center">
                <Link
                  href={buildHref({ ...query, page: query.page + 1 })}
                  className="inline-flex items-center justify-center gap-2"
                >
                  <Button variant="outline">Load more</Button>
                </Link>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  )
}
