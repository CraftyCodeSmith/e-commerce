"use client"

export function CatalogDetailFallback() {
  return (
    <div className="flex flex-col flex-1 items-center justify-center bg-zinc-50 dark:bg-black py-24">
      <p className="text-zinc-500 dark:text-zinc-400">Loading product...</p>
    </div>
  )
}
