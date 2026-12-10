import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isUuid } from "../../../../../lib/ids";
import { ProductFormView } from "../../../../../features/catalog/views/product-form-view";

export const metadata: Metadata = { title: "Edit product · Admin" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const id = (await params).id;
  if (!isUuid(id)) notFound();
  return <ProductFormView productId={id} />;
}
