import type { Metadata } from "next";
import { AdminProductsView } from "../../../../features/catalog/views/admin-products-view";

export const metadata: Metadata = { title: "Products · Admin" };
export default function Page() {
  return <AdminProductsView />;
}
