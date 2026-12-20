import { NextResponse } from "next/server"

import { listCategories } from "@/features/catalog/repositories"

export async function GET(): Promise<Response> {
  const categories = await listCategories()
  return NextResponse.json({ categories })
}
