import type { Metadata } from "next";
import { AdminOrdersView } from "../../../../features/admin/views/admin-orders-view";

export const metadata: Metadata = { title: "Orders · Admin" };

export default function Page() {
  return <AdminOrdersView />;
}
