import { cookies } from "next/headers"
import { NextResponse } from "next/server"

import { getGuestCart, getUserCart } from "@/features/cart/repositories"
import { getServerSession } from "@/lib/auth-utils"

export async function GET(): Promise<Response> {
  const session = await getServerSession()

  let cart
  if (session) {
    cart = await getUserCart(session.user.id)
  } else {
    const token = (await cookies()).get("guest_token")?.value
    if (!token) {
      return NextResponse.json({ items: [], updatedAt: new Date().toISOString() })
    }
    cart = await getGuestCart(token)
  }

  return NextResponse.json(cart)
}
