import type { Metadata } from "next";
import { WishlistView } from "../../../features/shop/views/wishlist-view";

export const metadata: Metadata = { title: "Wishlist" };

export default function Page() {
  return <WishlistView />;
}
