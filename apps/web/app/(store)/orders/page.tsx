import type { Metadata } from "next";
import { OrdersView } from "../../../features/shop/views/orders-view";

export const metadata: Metadata = { title: "My orders" };

export default function Page() {
  return <OrdersView />;
}
