"use client"

import { Suspense } from "react"

import { CatalogDetailContent } from "./catalog-detail-content"
import { CatalogDetailFallback } from "./catalog-detail-fallback"

export default function CatalogDetailPage() {
  return (
    <Suspense fallback={<CatalogDetailFallback />}>
      <CatalogDetailContent />
    </Suspense>
  )
}
