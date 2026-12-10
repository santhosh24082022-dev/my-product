"use client";

import { Button } from "@repo/ui/button";
import { Field } from "@repo/ui/field";
import { Input } from "@repo/ui/input";
import { PasswordInput } from "@repo/ui/password-input";
import { useAdminRegisterController } from "../controllers/use-admin-register-controller";
import { FormError } from "./auth-shell";
import { OtpStep } from "./otp-step";

export function AdminRegisterView() {
  const { form, otp, error, submit, startOver, busy } = useAdminRegisterController();
  const { register, formState } = form;
  const { errors } = formState;

  if (otp.challenge) return <OtpStep otp={otp} onBack={startOver} />;

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <FormError message={error} />
      <Field label="Full name" htmlFor="full_name" error={errors.full_name?.message}>
        <Input id="full_name" autoComplete="name" disabled={busy} invalid={!!errors.full_name} {...register("full_name")} />
      </Field>
      <Field label="Email" htmlFor="email" error={errors.email?.message}>
        <Input id="email" type="email" autoComplete="email" placeholder="you@gmail.com" disabled={busy} invalid={!!errors.email} {...register("email")} />
      </Field>
      <Field label="Password" htmlFor="password" error={errors.password?.message} hint="At least 8 characters, with a letter and a number">
        <PasswordInput id="password" autoComplete="new-password" disabled={busy} invalid={!!errors.password} {...register("password")} />
      </Field>
      <Field label="Confirm password" htmlFor="confirm" error={errors.confirm?.message}>
        <PasswordInput id="confirm" autoComplete="new-password" disabled={busy} invalid={!!errors.confirm} {...register("confirm")} />
      </Field>
      <Field label="Admin code" htmlFor="admin_code" error={errors.admin_code?.message} hint="The ADMIN_SIGNUP_CODE set on the server">
        <PasswordInput id="admin_code" autoComplete="off" disabled={busy} invalid={!!errors.admin_code} {...register("admin_code")} />
      </Field>
      <Button type="submit" loading={busy} className="w-full">
        Send verification code
      </Button>
    </form>
  );
}
