import { ProductDetailView } from "../../../../features/catalog/views/product-detail-view";

export default async function ProductPage({ params }: { params: Promise<{ slug: string }> }) {
  return <ProductDetailView slug={(await params).slug} />;
}
