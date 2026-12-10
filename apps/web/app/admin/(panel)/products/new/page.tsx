import type { Metadata } from "next";
import { ProductFormView } from "../../../../../features/catalog/views/product-form-view";

export const metadata: Metadata = { title: "New product · Admin" };
export default function Page() {
  return <ProductFormView />;
}
