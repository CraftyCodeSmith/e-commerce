"use client"

import { useState } from "react"

import { addToCart } from "@/features/cart/actions"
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

type CatalogDetailContentProps = {
  product: Product
  imageUrl: string
}

export function CatalogDetailContent({ product, imageUrl }: CatalogDetailContentProps) {
  const { toast } = useToast()
  const [qty, setQty] = useState(1)
  const [adding, setAdding] = useState(false)

  const handleAddToCart = async () => {
    setAdding(true)
    try {
      const result = await addToCart({ skuId: product.skuId, qty })
      if (result.ok) {
        toast({ description: `Added ${qty} × ${product.title} to cart` })
      } else {
        toast({ description: result.error ?? "Failed to add to cart" })
      }
    } finally {
      setAdding(false)
    }
  }

  return (
    <div className="flex flex-col flex-1 bg-zinc-50 dark:bg-black">
      <div className="flex-1 max-w-5xl mx-auto px-4 py-8 sm:px-6 lg:px-8">
        <Card className="flex flex-col lg:flex-row gap-8">
          <div className="lg:w-1/2">
            <CardContent className="flex items-center justify-center h-96 bg-white dark:bg-zinc-950 p-4">
              <Image
                src={imageUrl}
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
                disabled={adding || product.remainingQty < qty}
                className="w-full sm:w-auto"
              >
                {adding ? "Adding..." : "Add to cart"}
              </Button>
            </CardFooter>
          </div>
        </Card>
      </div>
    </div>
  )
}
