import { NextResponse } from "next/server"

import { getProductBySkuId } from "@/features/catalog/repositories"

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ skuId: string }> },
): Promise<Response> {
  const { skuId } = await params
  const product = await getProductBySkuId(skuId)
  if (!product) {
    return NextResponse.json({ error: "Product not found" }, { status: 404 })
  }
  return NextResponse.json(product)
}
