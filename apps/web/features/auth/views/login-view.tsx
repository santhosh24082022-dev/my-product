"use client";

import Link from "next/link";
import { ROUTES } from "@repo/config";
import { Button } from "@repo/ui/button";
import { Field } from "@repo/ui/field";
import { Input } from "@repo/ui/input";
import { PasswordInput } from "@repo/ui/password-input";
import { useLoginController } from "../controllers/use-login-controller";
import { FormError } from "./auth-shell";
import { OtpStep } from "./otp-step";

/** Used by both /login and /admin/login: admins and customers sign in the same way. */
export function LoginView() {
  const { form, otp, error, submit, startOver, busy } = useLoginController();
  const { register, formState } = form;

  if (otp.challenge) return <OtpStep otp={otp} onBack={startOver} />;

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <FormError message={error} />
      <Field label="Email" htmlFor="email" error={formState.errors.email?.message}>
        <Input id="email" type="email" autoComplete="username" placeholder="you@gmail.com" disabled={busy} invalid={!!formState.errors.email} {...register("email")} />
      </Field>
      <Field label="Password" htmlFor="password" error={formState.errors.password?.message}>
        <PasswordInput id="password" autoComplete="current-password" disabled={busy} invalid={!!formState.errors.password} {...register("password")} />
      </Field>
      <div className="-mt-2 text-right">
        <Link href={ROUTES.forgotPassword} className="text-sm font-medium text-primary hover:underline">
          Forgot password?
        </Link>
      </div>
      <Button type="submit" loading={busy} className="w-full">
        Continue
      </Button>
      <p className="text-center text-xs text-muted-foreground">Next, we&apos;ll email you a one-time code to finish signing in.</p>
    </form>
  );
}
