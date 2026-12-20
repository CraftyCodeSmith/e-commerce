export function productImageUrl(imageS3Key: string | null | undefined): string {
  if (!imageS3Key) return placeholderImageUrl()
  const base = process.env.S3_PUBLIC_BASE_URL
  if (!base) return placeholderImageUrl()
  return `${base.replace(/\/+$/, "")}/${imageS3Key.replace(/^\/+/, "")}`
}

function placeholderImageUrl(): string {
  return "https://placehold.co/600x600/png?text=Product"
}
