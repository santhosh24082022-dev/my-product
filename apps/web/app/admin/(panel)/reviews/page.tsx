import type { Metadata } from "next";
import { AdminReviewsView } from "../../../../features/reviews/views/admin-reviews-view";

export const metadata: Metadata = { title: "Reviews · Admin" };

export default function Page() {
  return <AdminReviewsView />;
}
