"use client"

import { useState } from "react"

import { checkoutAction } from "@/features/checkout/actions"
import type { CartItem } from "@/features/cart/schemas"
import { useToast } from "@/components/ui/use-toast"
import { Button } from "@/components/ui/button"
import Image from "next/image"
import Link from "next/link"
import { productImageUrl } from "@/features/catalog/images"
import { useRouter } from "next/navigation"

export function CheckoutForm({
  items,
  idempotencyKey,
}: {
  items: CartItem[]
  idempotencyKey: string
}) {
  const [pending, setPending] = useState(false)
  const { toast } = useToast()
  const router = useRouter()

  const currency = items.find((i) => i.currency)?.currency ?? "INR"
  const subtotal = items.reduce(
    (sum, item) => sum + (item.priceMinor ?? 0) * item.qty,
    0,
  )

  async function handleSubmit() {
    setPending(true)
    try {
      const result = await checkoutAction({
        idempotencyKey,
        items: items.map((i) => ({ skuId: i.skuId, qty: i.qty })),
        currency,
      })
      if (result.ok) {
        toast({
          description: `Order ${result.orderId} placed successfully`,
        })
        router.push(`/orders/${result.orderId}`)
        router.refresh()
      } else {
        let message = result.error.message
        if (
          result.error.code === "RATE_LIMITED" &&
          result.error.retryAfterSeconds
        ) {
          message += ` Try again in ${result.error.retryAfterSeconds}s.`
        }
        toast({ description: message })
      }
    } finally {
      setPending(false)
    }
  }

  return (
    <div className="w-full max-w-md rounded-xl border border-zinc-200 bg-white p-6 shadow-sm sm:p-8 dark:border-zinc-800 dark:bg-zinc-950">
      <h1 className="text-2xl font-semibold tracking-tight">Checkout</h1>
      <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
        Review your order and place it. Payment is completed separately.
      </p>

      <ul className="mt-6 divide-y divide-zinc-200 dark:divide-zinc-800">
        {items.map((item) => (
          <li key={item.skuId} className="flex gap-4 py-4">
            <Image
              src={productImageUrl(item.imageS3Key)}
              alt={item.title ?? item.skuId}
              className="h-16 w-16 shrink-0 rounded-lg border border-zinc-200 object-cover dark:border-zinc-800"
            />
            <div className="flex flex-1 flex-col gap-1">
              <span className="text-sm font-medium text-zinc-900 dark:text-zinc-50">
                {item.title ?? item.skuId}
              </span>
              <span className="text-xs text-zinc-500 dark:text-zinc-400">
                SKU: {item.skuId} · {item.qty} ×{" "}
                {(item.priceMinor ?? 0) / 100} {currency}
              </span>
            </div>
            <span className="text-sm font-medium text-zinc-900 dark:text-zinc-50">
              {(item.priceMinor ?? 0) * item.qty / 100} {currency}
            </span>
          </li>
        ))}
      </ul>

      <div className="mt-6 flex items-center justify-between border-t border-zinc-200 pt-4 dark:border-zinc-800">
        <span className="text-sm font-medium text-zinc-900 dark:text-zinc-50">
          Subtotal
        </span>
        <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-50">
          {subtotal / 100} {currency}
        </span>
      </div>

      <div className="mt-6">
        <Button
          type="button"
          disabled={pending || items.length === 0}
          onClick={handleSubmit}
          className="w-full"
        >
          {pending ? "Placing order..." : "Place order"}
        </Button>
      </div>

      {items.length === 0 && (
        <div className="mt-6 p-6 rounded-xl border border-zinc-200 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-950">
          <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-50">
            Your cart is empty
          </h2>
          <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
            Add items to your cart before checking out.
          </p>
          <Link href="/catalog" className="mt-4 inline-block">
            <Button variant="outline">Browse the catalog</Button>
          </Link>
        </div>
      )}
    </div>
  )
}
