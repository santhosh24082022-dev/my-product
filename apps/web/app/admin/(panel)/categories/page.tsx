import type { Metadata } from "next";
import { AdminCategoriesView } from "../../../../features/catalog/views/admin-categories-view";

export const metadata: Metadata = { title: "Categories · Admin" };
export default function Page() {
  return <AdminCategoriesView />;
}
