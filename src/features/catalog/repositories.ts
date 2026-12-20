import { and, asc, desc, eq, ilike, or } from "drizzle-orm"
import type { SQL } from "drizzle-orm"

import { db } from "@/db/client"
import { products } from "@/db/schema"

import type { CatalogQuery, Product, ProductList } from "./schemas"
import { productListSchema, productSchema } from "./schemas"

function serializeRow(row: typeof products.$inferSelect): Product {
  const updatedAt = row.updatedAt
  return {
    id: row.id,
    skuId: row.skuId,
    title: row.title,
    description: row.description,
    category: row.category,
    currency: row.currency,
    priceMinor: row.priceMinor,
    taxBps: row.taxBps,
    remainingQty: row.remainingQty,
    isActive: row.isActive,
    imageS3Key: row.imageS3Key ?? null,
    updatedAt: updatedAt instanceof Date ? updatedAt.toISOString() : String(updatedAt),
  }
}

function buildOrderBy(sort: string) {
  switch (sort) {
    case "price_asc":
      return [asc(products.priceMinor), asc(products.id)] as const
    case "price_desc":
      return [desc(products.priceMinor), asc(products.id)] as const
    case "title_asc":
      return [asc(products.title), asc(products.id)] as const
    default:
      return [desc(products.updatedAt), asc(products.id)] as const
  }
}

export async function listProducts(params: CatalogQuery): Promise<ProductList> {
  const { category, search, sort, page, limit } = params

  const conditions: (SQL<unknown> | undefined)[] = [eq(products.isActive, true)]
  if (category) conditions.push(eq(products.category, category))
  if (search) {
    const term = `%${search}%`
    conditions.push(
      or(ilike(products.title, term), ilike(products.description, term)),
    )
  }

  const rows = await db
    .select()
    .from(products)
    .where(and(...conditions))
    .orderBy(...buildOrderBy(sort))
    .limit(limit + 1)
    .offset((page - 1) * limit)

  const hasMore = rows.length > limit
  const pageRows = hasMore ? rows.slice(0, limit) : rows

  return productListSchema.parse({
    products: pageRows.map((row) => productSchema.parse(serializeRow(row))),
    hasMore,
  })
}

export async function getProductBySkuId(skuId: string): Promise<Product | null> {
  const row = await db
    .select()
    .from(products)
    .where(eq(products.skuId, skuId))
    .limit(1)

  if (!row[0]) return null
  return productSchema.parse(serializeRow(row[0]))
}

export async function listCategories(): Promise<string[]> {
  const rows = await db
    .selectDistinct({ category: products.category })
    .from(products)
    .where(eq(products.isActive, true))
    .orderBy(products.category)

  return rows.map((row) => row.category)
}
