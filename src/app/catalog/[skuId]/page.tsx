import { notFound } from "next/navigation"

import { getProductBySkuId } from "@/features/catalog/repositories"
import { productImageUrl } from "@/features/catalog/images"
import { CatalogDetailContent } from "./catalog-detail-content"

export default async function CatalogDetailPage({
  params,
}: {
  params: Promise<{ skuId: string }>
}) {
  const { skuId } = await params
  const product = await getProductBySkuId(skuId)
  if (!product) notFound()

  return (
    <CatalogDetailContent
      product={product}
      imageUrl={productImageUrl(product.imageS3Key)}
    />
  )
}
