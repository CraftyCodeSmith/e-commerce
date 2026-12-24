import Link from "next/link"
import { notFound } from "next/navigation"

import { requireAuth } from "@/lib/auth-utils"
import { getOrderForUser } from "@/features/orders/repositories"
import { Button } from "@/components/ui/button"

export default async function OrderDetailPage({
  params,
}: {
  params: Promise<{ orderId: string }>
}) {
  const session = await requireAuth()
  const { orderId } = await params

  const order = await getOrderForUser(orderId, session.user.id)
  if (!order) notFound()

  return (
    <main className="flex min-h-screen items-center justify-center bg-zinc-50 px-4 py-12 dark:bg-black">
      <div className="w-full max-w-md rounded-xl border border-zinc-200 bg-white p-6 shadow-sm sm:p-8 dark:border-zinc-800 dark:bg-zinc-950">
        <div className="flex items-center justify-between mb-6">
          <Link href="/orders" className="text-sm font-medium text-primary underline-offset-4 hover:underline">
            ← Back to orders
          </Link>
        </div>
        <h1 className="text-2xl font-semibold tracking-tight mb-1">
          Order {order.order.id.slice(0, 8)}
        </h1>
        <p className="text-sm text-zinc-500 dark:text-zinc-400 mb-6">
          {order.order.status} · {order.order.currency} ·
          {new Date(order.order.createdAt).toLocaleDateString()}
        </p>

        <ul className="divide-y divide-zinc-200 dark:divide-zinc-800 mb-6">
          {order.items.map((item) => (
            <li key={item.id} className="flex gap-4 py-4">
              <span className="text-sm text-zinc-900 dark:text-zinc-50">
                {item.title}
              </span>
              <span className="flex-1 text-right text-sm text-zinc-500 dark:text-zinc-400">
                {item.qty} × {(item.unitPriceMinor / 100).toFixed(2)}
              </span>
              <span className="text-sm font-medium text-zinc-900 dark:text-zinc-50">
                {(item.subtotalMinor / 100).toFixed(2)}
              </span>
            </li>
          ))}
        </ul>

        <div className="flex items-center justify-between border-t border-zinc-200 pt-4 dark:border-zinc-800">
          <span className="text-sm font-medium text-zinc-900 dark:text-zinc-50">
            Total
          </span>
          <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-50">
            {(order.order.totalMinor / 100).toFixed(2)} {order.order.currency}
          </span>
        </div>

        <div className="mt-6">
          <Link href="/orders">
            <Button variant="outline">Back to orders</Button>
          </Link>
        </div>
      </div>
    </main>
  )
}
