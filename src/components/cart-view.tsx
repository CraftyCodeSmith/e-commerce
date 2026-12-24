"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"

import {
  clearCart,
  removeFromCart,
  updateCartItem,
} from "@/features/cart/actions"
import type { CartItem } from "@/features/cart/schemas"
import { Button } from "@/components/ui/button"
import { useToast } from "@/components/ui/use-toast"
import Image from "next/image"

type CartViewItem = CartItem & { imageUrl: string }

type CartViewProps = {
  items: CartViewItem[]
}

export function CartView({ items }: CartViewProps) {
  const router = useRouter()
  const { toast } = useToast()
  const [pendingKeys, setPendingKeys] = useState<Set<string>>(new Set())

  const subtotal = items.reduce(
    (sum, item) => sum + (item.priceMinor ?? 0) * item.qty,
    0,
  )
  const currency = items.find((i) => i.currency)?.currency ?? "INR"
  const allPriced = items.every((i) => i.priceMinor !== undefined)

  const isPending = (skuId: string) => pendingKeys.has(skuId)

  const handleUpdate = async (skuId: string, qty: number) => {
    setPendingKeys((prev) => new Set([...prev, skuId]))
    try {
      const result = await updateCartItem({ skuId, qty })
      if (result.ok) {
        router.refresh()
      } else {
        toast({ description: result.error ?? "Failed to update cart" })
      }
    } finally {
      setPendingKeys((prev) => {
        const next = new Set(prev)
        next.delete(skuId)
        return next
      })
    }
  }

  const handleRemove = async (skuId: string) => {
    setPendingKeys((prev) => new Set([...prev, skuId]))
    try {
      const result = await removeFromCart({ skuId })
      if (result.ok) {
        router.refresh()
        toast({ description: "Item removed from cart" })
      } else {
        toast({ description: result.error ?? "Failed to remove item" })
      }
    } finally {
      setPendingKeys((prev) => {
        const next = new Set(prev)
        next.delete(skuId)
        return next
      })
    }
  }

  const handleClear = async () => {
    setPendingKeys(new Set(items.map((i) => i.skuId)))
    try {
      const result = await clearCart()
      if (result.ok) {
        router.refresh()
        toast({ description: "Cart cleared" })
      } else {
        toast({ description: result.error ?? "Failed to clear cart" })
      }
    } finally {
      setPendingKeys(new Set())
    }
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
          <li key={item.skuId} className="flex gap-4 py-6">
            <Image
              src={item.imageUrl}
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
                    disabled={isPending(item.skuId)}
                    onClick={() =>
                      handleUpdate(item.skuId, Math.max(1, item.qty - 1))
                    }
                    aria-label="Decrease quantity"
                  >
                    −
                  </Button>
                  <span className="w-8 text-center">{item.qty}</span>
                  <Button
                    variant="outline"
                    size="icon"
                    disabled={isPending(item.skuId)}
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
                  disabled={isPending(item.skuId)}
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
