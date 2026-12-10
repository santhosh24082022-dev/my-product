import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ProductFormView } from "../../../../../features/catalog/views/product-form-view";

export const metadata: Metadata = { title: "Edit product · Admin" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id < 1) notFound();
  return <ProductFormView productId={id} />;
}
