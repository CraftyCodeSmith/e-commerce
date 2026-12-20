import { z } from "zod"

export const cartItemSchema = z.object({
  skuId: z.string(),
  qty: z.number().int().min(1),
  title: z.string().optional(),
  priceMinor: z.number().optional(),
  currency: z.string().optional(),
  imageS3Key: z.string().nullable().optional(),
})

export type CartItem = z.infer<typeof cartItemSchema>

export const cartSchema = z.object({
  items: z.array(cartItemSchema),
  updatedAt: z.string(),
})

export type Cart = z.infer<typeof cartSchema>

export const addToCartSchema = z.object({
  skuId: z.string(),
  qty: z.coerce.number().int().min(1).default(1),
})

export type AddToCartInput = z.infer<typeof addToCartSchema>

export const updateCartItemSchema = z.object({
  skuId: z.string(),
  qty: z.coerce.number().int().min(1),
})

export type UpdateCartItemInput = z.infer<typeof updateCartItemSchema>

export const mergeCartSchema = z.object({
  guestToken: z.string().min(1),
})

export type MergeCartInput = z.infer<typeof mergeCartSchema>
