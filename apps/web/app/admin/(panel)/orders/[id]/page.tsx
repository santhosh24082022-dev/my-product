import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AdminOrderDetailView } from "../../../../../features/admin/views/admin-order-detail-view";

export const metadata: Metadata = { title: "Order · Admin" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id < 1) notFound();
  return <AdminOrderDetailView orderId={id} />;
}
