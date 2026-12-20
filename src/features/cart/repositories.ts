import { redis } from "@/lib/redis"

import type { Cart } from "./schemas"

const TTL_SECONDS = 30 * 24 * 60 * 60

function guestKey(token: string): string {
  return `cart:guest:${token}`
}

function userKey(userId: string): string {
  return `cart:user:${userId}`
}

function emptyCart(): Cart {
  return { items: [], updatedAt: new Date().toISOString() }
}

async function getCartFromRedis(key: string): Promise<Cart> {
  try {
    const raw = await redis.get(key)
    if (!raw) return emptyCart()
    const parsed = JSON.parse(raw) as Cart
    return {
      items: Array.isArray(parsed.items) ? parsed.items : [],
      updatedAt: typeof parsed.updatedAt === "string" ? parsed.updatedAt : new Date().toISOString(),
    }
  } catch {
    return emptyCart()
  }
}

async function setCartToRedis(key: string, cart: Cart): Promise<void> {
  try {
    await redis.setex(key, TTL_SECONDS, JSON.stringify(cart))
  } catch {
    // Degrade gracefully when Redis is unavailable
  }
}

export async function getGuestCart(token: string): Promise<Cart> {
  return getCartFromRedis(guestKey(token))
}

export async function setGuestCart(token: string, cart: Cart): Promise<void> {
  return setCartToRedis(guestKey(token), cart)
}

export async function deleteGuestCart(token: string): Promise<void> {
  try {
    await redis.del(guestKey(token))
  } catch {
    // ignore
  }
}

export async function getUserCart(userId: string): Promise<Cart> {
  return getCartFromRedis(userKey(userId))
}

export async function setUserCart(userId: string, cart: Cart): Promise<void> {
  return setCartToRedis(userKey(userId), cart)
}

export async function mergeCarts(guestToken: string, userId: string): Promise<Cart> {
  const [guest, user] = await Promise.all([
    getGuestCart(guestToken),
    getUserCart(userId),
  ])

  const merged: Cart = {
    items: [...user.items],
    updatedAt: new Date().toISOString(),
  }

  for (const item of guest.items) {
    const existing = merged.items.find((i) => i.skuId === item.skuId)
    if (existing) {
      existing.qty += item.qty
      if (existing.title === undefined && item.title !== undefined) {
        existing.title = item.title
        existing.priceMinor = item.priceMinor
        existing.currency = item.currency
        existing.imageS3Key = item.imageS3Key
      }
    } else {
      merged.items.push({ ...item })
    }
  }

  await setUserCart(userId, merged)
  await deleteGuestCart(guestToken)
  return merged
}

export function generateGuestToken(): string {
  return crypto.randomUUID()
}
