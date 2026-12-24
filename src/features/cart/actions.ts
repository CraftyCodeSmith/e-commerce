"use server"

import { z } from "zod"
import { cookies } from "next/headers"
import { redirect } from "next/navigation"

import { getProductBySkuId } from "@/features/catalog/repositories"
import {
  getGuestCart,
  getUserCart,
  setGuestCart,
  setUserCart,
  mergeCarts,
} from "@/features/cart/repositories"
import type { Cart, CartItem } from "@/features/cart/schemas"
import { addToCartSchema, updateCartItemSchema } from "@/features/cart/schemas"
import { getServerSession } from "@/lib/auth-utils"

const isProduction = process.env.NODE_ENV === "production"

type ActionResult =
  | { ok: true; cart: Cart }
  | { ok: false; error: string }

export type CartState = {
  token: string | null
  cart: Cart
  isGuest: boolean
  userId: string | null
}

async function getGuestToken(): Promise<string | null> {
  const cookieStore = await cookies()
  return cookieStore.get("guest_token")?.value ?? null
}

export async function ensureGuestToken(): Promise<{ token: string }> {
  const cookieStore = await cookies()
  let token = cookieStore.get("guest_token")?.value
  if (!token) {
    token = crypto.randomUUID()
    cookieStore.set("guest_token", token, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 30 * 24 * 60 * 60,
      ...(isProduction ? { secure: true } : {}),
    })
  }
  return { token }
}

export async function getCartState(): Promise<CartState> {
  const session = await getServerSession()
  if (session) {
    const cart = asCart(await getUserCart(session.user.id))
    return { token: null, cart, isGuest: false, userId: session.user.id }
  }

  const token = await getGuestToken()
  if (!token) {
    return { token: null, cart: emptyCart(), isGuest: true, userId: null }
  }

  const cart = asCart(await getGuestCart(token))
  return { token, cart, isGuest: true, userId: null }
}

function emptyCart(): Cart {
  return { items: [], updatedAt: new Date().toISOString() }
}

function asCart(cart: unknown): Cart {
  const items = Array.isArray((cart as Cart)?.items)
    ? (cart as Cart).items
    : []
  return {
    items,
    updatedAt:
      typeof (cart as Cart)?.updatedAt === "string"
        ? (cart as Cart).updatedAt
        : new Date().toISOString(),
  }
}

function upsertItem(
  items: CartItem[],
  item: CartItem,
  snapshot?: CartItem,
): CartItem {
  const existing = items.find((i) => i.skuId === item.skuId)
  if (existing) {
    existing.qty += item.qty
    if (existing.title === undefined && snapshot?.title !== undefined) {
      existing.title = snapshot.title
      existing.priceMinor = snapshot.priceMinor
      existing.currency = snapshot.currency
      existing.imageS3Key = snapshot.imageS3Key
    }
    return existing
  }
  const created: CartItem = { ...item }
  if (snapshot) {
    created.title = snapshot.title
    created.priceMinor = snapshot.priceMinor
    created.currency = snapshot.currency
    created.imageS3Key = snapshot.imageS3Key
  }
  items.push(created)
  return created
}

function snapshotFromProduct(product: Awaited<ReturnType<typeof getProductBySkuId>>): CartItem | undefined {
  if (!product) return undefined
  return {
    skuId: product.skuId,
    qty: 0,
    title: product.title,
    priceMinor: product.priceMinor,
    currency: product.currency,
    imageS3Key: product.imageS3Key ?? null,
  }
}

export async function getCart(): Promise<ActionResult> {
  try {
    const { cart } = await getCartState()
    return { ok: true, cart }
  } catch {
    return { ok: false, error: "Unable to load cart" }
  }
}

export async function addToCart(input: unknown): Promise<ActionResult> {
  const parsed = addToCartSchema.safeParse(input)
  if (!parsed.success) {
    return { ok: false, error: "Invalid cart item" }
  }
  const { skuId, qty } = parsed.data

  try {
    const product = await getProductBySkuId(skuId)
    if (!product) {
      return { ok: false, error: "Product no longer available" }
    }
    const snapshot = snapshotFromProduct(product)
    const now = new Date().toISOString()

    const session = await getServerSession()

    if (session) {
      const cart = asCart(await getUserCart(session.user.id))
      upsertItem(cart.items, { skuId, qty }, snapshot)
      cart.updatedAt = now
      await setUserCart(session.user.id, cart)
      return { ok: true, cart }
    }

    const { token } = await ensureGuestToken()
    const cart = asCart(await getGuestCart(token))
    upsertItem(cart.items, { skuId, qty }, snapshot)
    cart.updatedAt = now
    await setGuestCart(token, cart)
    return { ok: true, cart }
  } catch {
    return { ok: false, error: "Unable to add item to cart" }
  }
}

export async function updateCartItem(input: unknown): Promise<ActionResult> {
  const parsed = updateCartItemSchema.safeParse(input)
  if (!parsed.success) {
    return { ok: false, error: "Invalid cart item" }
  }
  const { skuId, qty } = parsed.data

  try {
    const session = await getServerSession()
    const now = new Date().toISOString()

    if (session) {
      const cart = asCart(await getUserCart(session.user.id))
      const existing = cart.items.find((i) => i.skuId === skuId)
      if (!existing) {
        return { ok: false, error: "Item not in cart" }
      }
      existing.qty = qty
      cart.updatedAt = now
      await setUserCart(session.user.id, cart)
      return { ok: true, cart }
    }

    const { token } = await ensureGuestToken()
    const cart = asCart(await getGuestCart(token))
    const existing = cart.items.find((i) => i.skuId === skuId)
    if (!existing) {
      return { ok: false, error: "Item not in cart" }
    }
    existing.qty = qty
    cart.updatedAt = now
    await setGuestCart(token, cart)
    return { ok: true, cart }
  } catch {
    return { ok: false, error: "Unable to update cart item" }
  }
}

export async function removeFromCart(input: unknown): Promise<ActionResult> {
  const parsed = z.object({ skuId: z.string() }).safeParse(input)
  if (!parsed.success) {
    return { ok: false, error: "Invalid request" }
  }
  const { skuId } = parsed.data

  try {
    const session = await getServerSession()
    const now = new Date().toISOString()

    if (session) {
      const cart = asCart(await getUserCart(session.user.id))
      cart.items = cart.items.filter((i) => i.skuId !== skuId)
      cart.updatedAt = now
      await setUserCart(session.user.id, cart)
      return { ok: true, cart }
    }

    const { token } = await ensureGuestToken()
    const cart = asCart(await getGuestCart(token))
    cart.items = cart.items.filter((i) => i.skuId !== skuId)
    cart.updatedAt = now
    await setGuestCart(token, cart)
    return { ok: true, cart }
  } catch {
    return { ok: false, error: "Unable to remove cart item" }
  }
}

export async function clearCart(): Promise<ActionResult> {
  try {
    const now = new Date().toISOString()
    const cart: Cart = { items: [], updatedAt: now }

    const session = await getServerSession()
    if (session) {
      await setUserCart(session.user.id, cart)
      return { ok: true, cart }
    }

    const { token } = await ensureGuestToken()
    await setGuestCart(token, cart)
    return { ok: true, cart }
  } catch {
    return { ok: false, error: "Unable to clear cart" }
  }
}

export async function mergeGuestCartOnLogin(): Promise<{ ok: true } | { ok: false; error: string }> {
  const session = await getServerSession()
  if (!session) {
    redirect("/login")
  }

  const token = await getGuestToken()
  if (!token) {
    return { ok: true }
  }

  try {
    await mergeCarts(token, session.user.id)
    return { ok: true }
  } catch {
    return { ok: false, error: "Unable to merge cart" }
  }
}
