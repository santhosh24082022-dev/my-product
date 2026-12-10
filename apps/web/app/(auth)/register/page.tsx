import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { ROUTES } from "@repo/config";
import { AuthShell } from "../../../features/auth/views/auth-shell";
import { RegisterView } from "../../../features/auth/views/register-view";

export const metadata: Metadata = { title: "Create account" };

export default function RegisterPage() {
  return (
    <AuthShell
      title="Create your account"
      subtitle="We'll email you a code to verify your address"
      footer={
        <>
          Already have an account?{" "}
          <Link href={ROUTES.login} className="font-medium text-primary hover:underline">
            Sign in
          </Link>
        </>
      }
    >
      <Suspense>
        <RegisterView />
      </Suspense>
    </AuthShell>
  );
}
