"use client"

import { useEffect, useState } from "react"

import { useParams } from "next/navigation"
import { useQuery, useQueryClient } from "@tanstack/react-query"

import { addToCart } from "@/features/cart/actions"
import { productImageUrl } from "@/features/catalog/images"
import type { Product } from "@/features/catalog/schemas"
import { Button } from "@/components/ui/button"
import { useToast } from "@/components/ui/use-toast"
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import Image from "next/image"

async function fetchProduct(skuId: string) {
  const res = await fetch(`/api/catalog/${encodeURIComponent(skuId)}`, {
    cache: "no-store",
  })
  if (!res.ok) throw new Error("Product not found")
  return res.json()
}

export function CatalogDetailContent() {
  const { toast } = useToast()
  const queryClient = useQueryClient()
  const [skuId, setSkuId] = useState<string | null>(null)
  const [qty, setQty] = useState(1)
  const paramsPromise = useParams()

  useEffect(() => {
    ;(async () => {
      const { skuId: param } = await paramsPromise
      setSkuId(typeof param === "string" ? param : null)
    })()
  }, [paramsPromise])

  const query = useQuery({
    queryKey: ["product", skuId],
    queryFn: () => fetchProduct(skuId!),
    enabled: !!skuId,
  })

  const product = query.data as Product | undefined

  const handleAddToCart = async () => {
    if (!product) return
    const result = await addToCart({ skuId: product.skuId, qty })
    if (result.ok) {
      toast({ description: `Added ${qty} × ${product.title} to cart` })
      queryClient.invalidateQueries({ queryKey: ["cart"] })
    } else {
      toast({ description: result.error ?? "Failed to add to cart" })
    }
  }

  if (!skuId) {
    return null
  }

  if (query.isPending) {
    return (
      <div className="flex flex-col flex-1 items-center justify-center bg-zinc-50 dark:bg-black py-24">
        <p className="text-zinc-500 dark:text-zinc-400">Loading product...</p>
      </div>
    )
  }

  if (query.error || !product) {
    return (
      <div className="flex flex-col flex-1 items-center justify-center bg-zinc-50 dark:bg-black py-24">
        <p className="text-red-500 dark:text-red-400">
          {String(query.error?.message ?? "Product not found")}
        </p>
      </div>
    )
  }

  return (
    <div className="flex flex-col flex-1 bg-zinc-50 dark:bg-black">
      <div className="flex-1 max-w-5xl mx-auto px-4 py-8 sm:px-6 lg:px-8">
        <Card className="flex flex-col lg:flex-row gap-8">
          <div className="lg:w-1/2">
            <CardContent className="flex items-center justify-center h-96 bg-white dark:bg-zinc-950 p-4">
              <Image
                src={productImageUrl(product.imageS3Key)}
                alt={product.title}
                className="max-h-full max-w-full object-contain"
              />
            </CardContent>
          </div>
          <div className="lg:w-1/2 flex flex-col gap-4">
            <CardHeader>
              <CardTitle className="text-2xl">{product.title}</CardTitle>
              <CardDescription className="text-zinc-500 dark:text-zinc-400">
                {product.category} · {product.currency} {product.priceMinor / 100}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <p className="text-zinc-600 dark:text-zinc-300">
                {product.description}
              </p>
              <p className="mt-4 text-sm text-zinc-500 dark:text-zinc-400">
                SKU: {product.skuId}
              </p>
              <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
                Stock: {product.remainingQty}
              </p>
            </CardContent>
            <CardFooter className="flex flex-col sm:flex-row sm:items-end gap-4">
              <div className="flex items-center gap-2">
                <label className="text-sm text-zinc-600 dark:text-zinc-400">
                  Qty
                </label>
                <input
                  type="number"
                  min="1"
                  value={qty}
                  onChange={(e) =>
                    setQty(Math.max(1, Number(e.target.value) || 1))
                  }
                  className="w-16 rounded-md border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 p-1 text-center"
                />
              </div>
              <Button
                onClick={handleAddToCart}
                disabled={query.isPending || product.remainingQty < qty}
                className="w-full sm:w-auto"
              >
                Add to cart
              </Button>
            </CardFooter>
          </div>
        </Card>
      </div>
    </div>
  )
}
