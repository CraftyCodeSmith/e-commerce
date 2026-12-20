"use client"

import { useCallback, useState } from "react"

import { useQuery, useQueryClient } from "@tanstack/react-query"

import { ProductCard } from "@/components/product-card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import type { ProductList } from "@/features/catalog/schemas"

const SORTS = [
  { value: "newest", label: "Newest" },
  { value: "price_asc", label: "Price: low to high" },
  { value: "price_desc", label: "Price: high to low" },
  { value: "title_asc", label: "Title: A-Z" },
] as const

async function fetchProducts({
  category,
  search,
  sort,
  page,
}: {
  category?: string
  search?: string
  sort: string
  page: number
}) {
  const params = new URLSearchParams({ page: String(page), sort })
  if (category) params.set("category", category)
  if (search) params.set("search", search)
  const res = await fetch(`/api/catalog?${params}`, { cache: "no-store" })
  if (!res.ok) throw new Error("Failed to load products")
  return res.json()
}

export default function CatalogPage() {
  const queryClient = useQueryClient()
  const [category, setCategory] = useState("")
  const [search, setSearch] = useState("")
  const [sort, setSort] = useState("newest")
  const [page, setPage] = useState(1)
  const [isLoadingMore, setIsLoadingMore] = useState(false)

  const { data: categoriesData } = useQuery({
    queryKey: ["catalog-categories"],
    queryFn: async () => {
      const res = await fetch("/api/catalog/categories", { cache: "no-store" })
      if (!res.ok) throw new Error("Failed to load categories")
      return res.json() as Promise<{ categories: string[] }>
    },
  })
  const categories = categoriesData?.categories ?? []

  const query = useQuery({
    queryKey: ["catalog", { category, search, sort }],
    queryFn: () => fetchProducts({ category, search, sort, page: 1 }),
  })

  const data = query.data as ProductList | undefined
  const products = data?.products ?? []
  const hasMore = Boolean(data?.hasMore)

  const loadMore = useCallback(async () => {
    if (!hasMore || isLoadingMore) return
    setIsLoadingMore(true)
    try {
      const more = await fetchProducts({
        category,
        search,
        sort,
        page: page + 1,
      })
      queryClient.setQueryData<ProductList>(
        ["catalog", { category, search, sort }],
        (old) => {
          if (!old) return old
          return {
            products: [...old.products, ...more.products],
            hasMore: more.hasMore,
          }
        },
      )
      setPage(page + 1)
    } finally {
      setIsLoadingMore(false)
    }
  }, [category, search, sort, page, hasMore, isLoadingMore, queryClient])

  const setCategoryFilter = (value: string) => {
    setCategory(value)
    setPage(1)
  }

  const setSearchFilter = (value: string) => {
    setSearch(value)
    setPage(1)
  }

  const setSortFilter = (value: string) => {
    setSort(value)
    setPage(1)
  }

  const resetFilters = () => {
    setCategory("")
    setSearch("")
    setSort("newest")
    setPage(1)
  }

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

        <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="flex flex-col gap-1">
            <Label htmlFor="search">Search</Label>
            <Input
              id="search"
              value={search}
              onChange={(e) => setSearchFilter(e.target.value)}
              placeholder="Search products..."
            />
          </div>
          <div className="flex flex-col gap-1">
            <Label htmlFor="category">Category</Label>
            <select
              id="category"
              value={category}
              onChange={(e) => setCategoryFilter(e.target.value)}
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
              value={sort}
              onChange={(e) => setSortFilter(e.target.value)}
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
            <Button variant="outline" onClick={resetFilters}>
              Reset filters
            </Button>
          </div>
        </div>

        {query.isPending && (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {Array.from({ length: 8 }).map((_, i) => (
              <div
                key={i}
                className="h-72 animate-pulse rounded-xl bg-zinc-200 dark:bg-zinc-900"
              />
            ))}
          </div>
        )}

        {!query.isPending && query.error && (
          <p className="text-red-500 dark:text-red-400">
            Failed to load products. Please try again.
          </p>
        )}

        {!query.isPending && !query.error && products.length === 0 && (
          <div className="rounded-xl border border-zinc-200 bg-white p-10 text-center dark:border-zinc-800 dark:bg-zinc-950">
            <p className="text-zinc-600 dark:text-zinc-300">
              No products match your filters.
            </p>
            <Button variant="link" className="mt-2" onClick={resetFilters}>
              Clear filters
            </Button>
          </div>
        )}

        {!query.isPending && !query.error && products.length > 0 && (
          <>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {products.map((product) => (
                <ProductCard key={product.skuId} product={product} />
              ))}
            </div>
            {hasMore && (
              <div className="mt-8 flex justify-center">
                <Button
                  variant="outline"
                  disabled={isLoadingMore}
                  onClick={loadMore}
                >
                  {isLoadingMore ? "Loading..." : "Load more"}
                </Button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  )
}
