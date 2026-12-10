"use client";

import { OTP_LENGTH } from "@repo/config";
import { Button } from "@repo/ui/button";
import { Field } from "@repo/ui/field";
import { Input } from "@repo/ui/input";
import { OtpInput } from "@repo/ui/otp-input";
import { PasswordInput } from "@repo/ui/password-input";
import { Spinner } from "@repo/ui/spinner";
import { useForgotPasswordController } from "../controllers/use-forgot-password-controller";
import { FormError } from "./auth-shell";

const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
const maskEmail = (email: string) => email.replace(/^(.)[^@]*(@.*)$/, "$1•••$2");

export function ForgotPasswordView() {
  const c = useForgotPasswordController();
  const { challenge, error } = c;

  if (!challenge) {
    const { register, formState } = c.emailForm;
    return (
      <form onSubmit={c.sendCode} noValidate className="space-y-4">
        <FormError message={error} />
        <Field label="Email" htmlFor="email" error={formState.errors.email?.message}>
          <Input id="email" type="email" autoComplete="email" placeholder="you@gmail.com" disabled={c.sending} invalid={!!formState.errors.email} autoFocus {...register("email")} />
        </Field>
        <Button type="submit" loading={c.sending} className="w-full">
          Send reset code
        </Button>
      </form>
    );
  }

  const { register, formState } = c.resetForm;
  const { errors } = formState;
  const outOfResends = challenge.resends_left <= 0;
  const busy = c.resetting || c.resending;

  return (
    <form onSubmit={c.submitReset} noValidate className="space-y-4">
      <p className="text-center text-sm text-muted-foreground">
        If <strong className="text-foreground">{maskEmail(challenge.email)}</strong> has an account, we emailed it a {OTP_LENGTH}-digit code.
      </p>
      <FormError message={c.expired ? "This code has expired. Request a new one." : error} />
      <OtpInput value={c.code} onChange={c.setCode} length={OTP_LENGTH} disabled={busy || c.expired} invalid={c.codeInvalid} autoFocus />
      {!c.expired && <p className="text-center text-xs text-muted-foreground">Code expires in {clock(c.secondsLeft)}</p>}
      <Field label="New password" htmlFor="new_password" error={errors.new_password?.message} hint="At least 8 characters, with a letter and a number">
        <PasswordInput id="new_password" autoComplete="new-password" disabled={busy} invalid={!!errors.new_password} {...register("new_password")} />
      </Field>
      <Field label="Confirm new password" htmlFor="confirm" error={errors.confirm?.message}>
        <PasswordInput id="confirm" autoComplete="new-password" disabled={busy} invalid={!!errors.confirm} {...register("confirm")} />
      </Field>
      <Button type="submit" loading={c.resetting} disabled={c.expired || c.resending} className="w-full">
        Reset password
      </Button>
      <div className="flex items-center justify-between text-sm">
        <button type="button" onClick={c.startOver} className="text-muted-foreground hover:text-foreground" disabled={busy}>
          Use a different email
        </button>
        {outOfResends && c.expired ? (
          <span className="text-muted-foreground">Start again to get a new code</span>
        ) : (
          <button type="button" onClick={c.resend} disabled={c.cooldown > 0 || busy || outOfResends} className="inline-flex items-center gap-2 font-medium text-primary disabled:text-muted-foreground">
            {c.resending && <Spinner />}
            {c.cooldown > 0 ? `Resend code in ${c.cooldown}s` : outOfResends ? "No resends left" : "Resend code"}
          </button>
        )}
      </div>
    </form>
  );
}
