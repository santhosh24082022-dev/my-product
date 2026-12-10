import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isUuid } from "../../../../../lib/ids";
import { AdminOrderDetailView } from "../../../../../features/admin/views/admin-order-detail-view";

export const metadata: Metadata = { title: "Order · Admin" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const id = (await params).id;
  if (!isUuid(id)) notFound();
  return <AdminOrderDetailView orderId={id} />;
}
