import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { ROUTES } from "@repo/config";
import { AdminRegisterView } from "../../../features/auth/views/admin-register-view";
import { AuthShell } from "../../../features/auth/views/auth-shell";

export const metadata: Metadata = { title: "Create admin account", robots: { index: false } };

export default function AdminRegisterPage() {
  return (
    <AuthShell
      title="Create admin account"
      subtitle="Needs the admin code from the server settings"
      footer={
        <>
          Already an admin?{" "}
          <Link href={ROUTES.adminLogin} className="font-medium text-primary hover:underline">
            Sign in
          </Link>
        </>
      }
    >
      <Suspense>
        <AdminRegisterView />
      </Suspense>
    </AuthShell>
  );
}
