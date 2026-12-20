"use client"

import Link from "next/link"

import { useQuery, useQueryClient } from "@tanstack/react-query"

import {
  clearCart,
  removeFromCart,
  updateCartItem,
} from "@/features/cart/actions"
import { productImageUrl } from "@/features/catalog/images"
import type { CartItem } from "@/features/cart/schemas"
import { Button } from "@/components/ui/button"
import { useToast } from "@/components/ui/use-toast"
import Image from "next/image"

type CartResponse = {
  items: CartItem[]
  updatedAt?: string
}

async function fetchCart() {
  const res = await fetch("/api/cart", { cache: "no-store" })
  if (!res.ok) throw new Error("Failed to load cart")
  return res.json()
}

export default function CartPage() {
  const { toast } = useToast()
  const queryClient = useQueryClient()

  const { data, isPending, error } = useQuery({
    queryKey: ["cart"],
    queryFn: fetchCart,
  })

  const cart = data as CartResponse | undefined
  const items = cart?.items ?? []

  const invalidate = async () => {
    await queryClient.invalidateQueries({ queryKey: ["cart"] })
  }

  const handleUpdate = async (skuId: string, qty: number) => {
    const result = await updateCartItem({ skuId, qty })
    if (result.ok) {
      await invalidate()
    } else {
      toast({ description: result.error ?? "Failed to update cart" })
    }
  }

  const handleRemove = async (skuId: string) => {
    const result = await removeFromCart({ skuId })
    if (result.ok) {
      await invalidate()
      toast({ description: "Item removed from cart" })
    } else {
      toast({ description: result.error ?? "Failed to remove item" })
    }
  }

  const handleClear = async () => {
    const result = await clearCart()
    if (result.ok) {
      await invalidate()
      toast({ description: "Cart cleared" })
    } else {
      toast({ description: result.error ?? "Failed to clear cart" })
    }
  }

  const subtotal = items.reduce(
    (sum, item) =>
      item.priceMinor === undefined ? sum : sum + item.priceMinor * item.qty,
    0,
  )
  const currency = items.find((i) => i.currency)?.currency ?? "INR"
  const allPriced = items.length === 0 || items.every((i) => i.priceMinor !== undefined)

  if (isPending) {
    return (
      <div className="flex-1 max-w-3xl mx-auto w-full px-4 py-12 sm:px-6">
        <p className="text-zinc-500 dark:text-zinc-400">Loading cart...</p>
      </div>
    )
  }

  if (error) {
    return (
      <div className="flex-1 max-w-3xl mx-auto w-full px-4 py-12 sm:px-6">
        <p className="text-red-500 dark:text-red-400">
          Failed to load your cart. Please try again.
        </p>
      </div>
    )
  }

  if (items.length === 0) {
    return (
      <div className="flex-1 max-w-3xl mx-auto w-full px-4 py-16 sm:px-6">
        <div className="rounded-xl border border-zinc-200 bg-white p-10 text-center dark:border-zinc-800 dark:bg-zinc-950">
          <h1 className="text-xl font-semibold text-zinc-900 dark:text-white">
            Your cart is empty
          </h1>
          <p className="mt-2 text-zinc-600 dark:text-zinc-400">
            Add some products to get started.
          </p>
          <Link href="/catalog" className="mt-6 inline-block">
            <Button>Browse the catalog</Button>
          </Link>
        </div>
      </div>
    )
  }

  return (
    <div className="flex-1 max-w-3xl mx-auto w-full px-4 py-12 sm:px-6">
      <div className="mb-8 flex items-center justify-between">
        <h1 className="text-2xl font-semibold text-zinc-900 dark:text-white">
          Your cart
        </h1>
        <Button variant="ghost" size="sm" onClick={handleClear}>
          Clear cart
        </Button>
      </div>

      <ul className="divide-y divide-zinc-200 dark:divide-zinc-800">
        {items.map((item) => (
          <li
            key={item.skuId}
            className="flex gap-4 py-6"
          >
            <Image
              src={productImageUrl(item.imageS3Key)}
              alt={item.title ?? item.skuId}
              className="h-24 w-24 shrink-0 rounded-lg border border-zinc-200 object-cover dark:border-zinc-800"
            />
            <div className="flex flex-1 flex-col gap-2">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <Link
                    href={`/catalog/${item.skuId}`}
                    className="font-medium text-zinc-900 hover:underline dark:text-zinc-50"
                  >
                    {item.title ?? item.skuId}
                  </Link>
                  <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
                    {item.priceMinor === undefined
                      ? "Price unavailable"
                      : `${item.currency ?? "INR"} ${(item.priceMinor / 100).toFixed(2)} each`}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="icon"
                    onClick={() => handleUpdate(item.skuId, Math.max(1, item.qty - 1))}
                    aria-label="Decrease quantity"
                  >
                    −
                  </Button>
                  <span className="w-8 text-center">{item.qty}</span>
                  <Button
                    variant="outline"
                    size="icon"
                    onClick={() => handleUpdate(item.skuId, item.qty + 1)}
                    aria-label="Increase quantity"
                  >
                    +
                  </Button>
                </div>
              </div>
              <div className="flex items-center justify-between">
                <p className="text-sm font-medium text-zinc-900 dark:text-zinc-50">
                  {item.priceMinor === undefined
                    ? "—"
                    : `${currency} ${(item.priceMinor * item.qty / 100).toFixed(2)}`}
                </p>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => handleRemove(item.skuId)}
                >
                  Remove
                </Button>
              </div>
            </div>
          </li>
        ))}
      </ul>

      <div className="mt-8 flex flex-col items-end gap-4 border-t border-zinc-200 pt-6 dark:border-zinc-800">
        <p className="text-lg font-semibold text-zinc-900 dark:text-white">
          Subtotal: {currency} {subtotal / 100}{" "}
          {allPriced ? "" : "(some items unpriced)"}
        </p>
        <div className="flex flex-wrap gap-3">
          <Link href="/catalog">
            <Button variant="outline">Continue shopping</Button>
          </Link>
          <Link href="/checkout">
            <Button>Checkout</Button>
          </Link>
        </div>
      </div>
    </div>
  )
}
