import { z } from "zod"

export const catalogQuerySchema = z.object({
  category: z.string().optional(),
  search: z.string().optional(),
  sort: z.enum(["newest", "price_asc", "price_desc", "title_asc"]).default("newest"),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
})

export type CatalogQuery = z.infer<typeof catalogQuerySchema>

export const productSchema = z.object({
  id: z.string().uuid(),
  skuId: z.string(),
  title: z.string(),
  description: z.string(),
  category: z.string(),
  currency: z.string(),
  priceMinor: z.number(),
  taxBps: z.number(),
  remainingQty: z.number(),
  isActive: z.boolean(),
  imageS3Key: z.string().nullable().optional(),
  updatedAt: z.string(),
})

export type Product = z.infer<typeof productSchema>

export const productListSchema = z.object({
  products: z.array(productSchema),
  hasMore: z.boolean(),
})

export type ProductList = z.infer<typeof productListSchema>
