import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { ROUTES } from "@repo/config";
import { AuthShell } from "../../../features/auth/views/auth-shell";
import { LoginView } from "../../../features/auth/views/login-view";

export const metadata: Metadata = { title: "Sign in" };

export default function LoginPage() {
  return (
    <AuthShell
      title="Welcome back"
      subtitle="Sign in with your email and password"
      footer={
        <>
          New here?{" "}
          <Link href={ROUTES.register} className="font-medium text-primary hover:underline">
            Create an account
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
