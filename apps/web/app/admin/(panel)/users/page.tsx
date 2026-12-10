import type { Metadata } from "next";
import { AdminUsersView } from "../../../../features/admin/views/admin-users-view";

export const metadata: Metadata = { title: "Users · Admin" };

export default function Page() {
  return <AdminUsersView />;
}
