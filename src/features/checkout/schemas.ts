import { z } from "zod"

export const CheckoutItemSchema = z.object({
  skuId: z.string().min(1),
  qty: z.number().int().positive(),
})

export const CheckoutRequestSchema = z.object({
  items: z.array(CheckoutItemSchema).min(1),
  currency: z.string().length(3).default("INR"),
})
export type CheckoutRequest = z.infer<typeof CheckoutRequestSchema>

export function canonicalHash(req: CheckoutRequest): string {
  const bySku = new Map<string, number>()
  for (const item of req.items) {
    bySku.set(item.skuId, (bySku.get(item.skuId) ?? 0) + item.qty)
  }
  const normalized = {
    currency: req.currency,
    items: [...bySku.entries()]
      .map(([skuId, qty]) => ({ skuId, qty }))
      .sort((a, b) => (a.skuId < b.skuId ? -1 : a.skuId > b.skuId ? 1 : 0)),
  }
  return JSON.stringify(normalized)
}
