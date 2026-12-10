import type { Metadata } from "next";
import Link from "next/link";
import { ROUTES } from "@repo/config";
import { AuthShell } from "../../../features/auth/views/auth-shell";
import { ForgotPasswordView } from "../../../features/auth/views/forgot-password-view";

export const metadata: Metadata = { title: "Reset password" };

export default function ForgotPasswordPage() {
  return (
    <AuthShell
      title="Reset your password"
      subtitle="We'll email you a code to set a new one"
      footer={
        <>
          Remembered it?{" "}
          <Link href={ROUTES.login} className="font-medium text-primary hover:underline">
            Back to sign in
          </Link>
        </>
      }
    >
      <ForgotPasswordView />
    </AuthShell>
  );
}
