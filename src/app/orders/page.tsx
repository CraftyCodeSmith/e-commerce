import Link from "next/link"

import { Button } from "@/components/ui/button"
import { requireAuth } from "@/lib/auth-utils"
import { listOrdersForUser } from "@/features/orders/repositories"

export default async function OrdersPage() {
  const session = await requireAuth()

  const orders = await listOrdersForUser(session.user.id, 20)

  return (
    <main className="flex min-h-screen items-center justify-center bg-zinc-50 px-4 py-12 dark:bg-black">
      <div className="w-full max-w-md rounded-xl border border-zinc-200 bg-white p-6 shadow-sm sm:p-8 dark:border-zinc-800 dark:bg-zinc-950">
        <div className="flex items-center justify-between mb-6">
          <h1 className="text-2xl font-semibold tracking-tight">Orders</h1>
          <Link href="/catalog" className="text-sm font-medium text-primary underline-offset-4 hover:underline">
            Continue shopping
          </Link>
        </div>
        <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
          Signed in as {session.user.email}
        </p>

        {orders.length === 0 ? (
          <p className="mt-6 text-sm text-zinc-500 dark:text-zinc-400">
            No orders yet.
          </p>
        ) : (
          <ul className="mt-6 divide-y divide-zinc-200 dark:divide-zinc-800">
            {orders.map((order) => (
              <li key={order.id} className="py-4 flex items-center justify-between">
                <div>
                  <Link
                    href={`/orders/${order.id}`}
                    className="font-medium text-zinc-900 hover:underline dark:text-zinc-50"
                  >
                    Order {order.id.slice(0, 8)}
                  </Link>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    {new Date(order.createdAt).toLocaleDateString()} ·
                    {order.status}
                  </p>
                </div>
                <span className="text-sm font-medium text-zinc-900 dark:text-zinc-50">
                  {order.totalMinor / 100} {order.currency}
                </span>
              </li>
            ))}
          </ul>
        )}

        <div className="mt-6">
          <Link href="/account">
            <Button variant="ghost" size="sm">Account</Button>
          </Link>
        </div>
      </div>
    </main>
  )
}
