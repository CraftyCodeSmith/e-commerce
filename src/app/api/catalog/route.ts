import { NextResponse } from "next/server"

import { listProducts } from "@/features/catalog/repositories"
import { catalogQuerySchema } from "@/features/catalog/schemas"

export async function GET(req: Request): Promise<Response> {
  const searchParams = new URL(req.url).searchParams

  const parsed = catalogQuerySchema.safeParse({
    category: searchParams.get("category") || undefined,
    search: searchParams.get("search") || undefined,
    sort: searchParams.get("sort") || undefined,
    page: searchParams.get("page") || undefined,
    limit: searchParams.get("limit") || undefined,
  })

  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid query parameters" },
      { status: 400 },
    )
  }

  const data = await listProducts(parsed.data)
  return NextResponse.json(data)
}
