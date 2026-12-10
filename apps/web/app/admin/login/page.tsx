import type { Metadata } from "next";
import Link from "next/link";
import { ROUTES } from "@repo/config";
import { Suspense } from "react";
import { AuthShell } from "../../../features/auth/views/auth-shell";
import { LoginView } from "../../../features/auth/views/login-view";

export const metadata: Metadata = { title: "Admin sign in" };

export default function AdminLoginPage() {
  return (
    <AuthShell
      title="Admin sign in"
      subtitle="Authorised staff only"
      footer={
        <>
          Need an admin account?{" "}
          <Link href={ROUTES.adminRegister} className="font-medium text-primary hover:underline">
            Create one
          </Link>
        </>
      }
    >
      <Suspense>
        <LoginView />
      </Suspense>
    </AuthShell>
  );
}
