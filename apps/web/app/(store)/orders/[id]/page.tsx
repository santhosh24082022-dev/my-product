import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { isUuid } from "../../../../lib/ids";
import { OrderDetailView } from "../../../../features/shop/views/order-detail-view";

export const metadata: Metadata = { title: "Order" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const id = (await params).id;
  if (!isUuid(id)) notFound();
  return (
    <Suspense>
      <OrderDetailView orderId={id} />
    </Suspense>
  );
}
