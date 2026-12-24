import Link from "next/link"

import { getCartState } from "@/features/cart/actions"
import { CheckoutForm } from "@/features/checkout/form"
import { Button } from "@/components/ui/button"

export default async function CheckoutPage() {
  const { cart } = await getCartState()

  if (cart.items.length === 0) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-zinc-50 px-4 py-12 dark:bg-black">
        <div className="w-full max-w-md rounded-xl border border-zinc-200 bg-white p-6 shadow-sm sm:p-8 dark:border-zinc-800 dark:bg-zinc-950">
          <h1 className="text-2xl font-semibold tracking-tight">Checkout</h1>
          <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
            Your cart is empty. Add items before checking out.
          </p>
          <div className="mt-6">
            <Link href="/catalog" className="inline-block">
              <Button>Browse the catalog</Button>
            </Link>
          </div>
        </div>
      </main>
    )
  }

  const idempotencyKey = crypto.randomUUID()

  return (
    <main className="flex min-h-screen items-center justify-center bg-zinc-50 px-4 py-12 dark:bg-black">
      <CheckoutForm items={cart.items} idempotencyKey={idempotencyKey} />
    </main>
  )
}
