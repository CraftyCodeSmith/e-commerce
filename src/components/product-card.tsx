"use client"

import { useState } from "react"

import Link from "next/link"

import { useQueryClient } from "@tanstack/react-query"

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

export function ProductCard({ product }: { product: Product }) {
  const { toast } = useToast()
  const queryClient = useQueryClient()
  const [adding, setAdding] = useState(false)

  const handleAdd = async () => {
    setAdding(true)
    try {
      const result = await addToCart({ skuId: product.skuId, qty: 1 })
      if (result.ok) {
        toast({ description: `Added ${product.title} to cart` })
        queryClient.invalidateQueries({ queryKey: ["cart"] })
      } else {
        toast({ description: result.error ?? "Failed to add to cart" })
      }
    } finally {
      setAdding(false)
    }
  }

  return (
    <Card className="flex flex-col">
      <CardHeader>
        <CardTitle className="text-base">{product.title}</CardTitle>
        <CardDescription className="text-xs text-zinc-500 dark:text-zinc-400">
          {product.category} · {product.currency}{" "}
          {(product.priceMinor ?? 0) / 100}
        </CardDescription>
      </CardHeader>
      <CardContent className="relative flex-1 min-h-40 bg-white dark:bg-zinc-950 border-b">
        <Link href={`/catalog/${product.skuId}`} className="absolute inset-0">
          <Image
            src={productImageUrl(product.imageS3Key)}
            alt={product.title}
            className="h-full w-full object-contain p-4"
          />
        </Link>
      </CardContent>
      <CardFooter className="mt-auto flex items-center justify-between gap-2">
        <Link
          href={`/catalog/${product.skuId}`}
          className="text-sm font-medium text-primary underline-offset-4 hover:underline"
        >
          Details
        </Link>
        <Button size="sm" onClick={handleAdd} disabled={adding}>
          {adding ? "Adding..." : "Add to cart"}
        </Button>
      </CardFooter>
    </Card>
  )
}
