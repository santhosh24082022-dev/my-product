import type { Metadata } from "next";
import { AdminCouponsView } from "../../../../features/reviews/views/admin-coupons-view";

export const metadata: Metadata = { title: "Coupons · Admin" };

export default function Page() {
  return <AdminCouponsView />;
}
