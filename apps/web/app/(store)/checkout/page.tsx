import type { Metadata } from "next";
import { CheckoutView } from "../../../features/shop/views/checkout-view";

export const metadata: Metadata = { title: "Checkout" };

export default function Page() {
  return <CheckoutView />;
}
