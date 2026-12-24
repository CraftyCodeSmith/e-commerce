import { getCartState } from "@/features/cart/actions"
import { productImageUrl } from "@/features/catalog/images"
import { CartView } from "@/components/cart-view"

export default async function CartPage() {
  const { cart } = await getCartState()
  const items = cart.items.map((item) => ({
    ...item,
    imageUrl: productImageUrl(item.imageS3Key),
  }))
  return <CartView items={items} />
}
