"use client";

import { OTP_LENGTH } from "@repo/config";
import { Button } from "@repo/ui/button";
import { OtpInput } from "@repo/ui/otp-input";
import { Spinner } from "@repo/ui/spinner";
import type { useEmailOtp } from "../controllers/use-email-otp";
import { FormError } from "./auth-shell";

const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

/** "ada@gmail.com" → "a•••@gmail.com" */
const maskEmail = (email: string) => email.replace(/^(.)[^@]*(@.*)$/, "$1•••$2");

/** The code screen shared by sign-in and sign-up. */
export function OtpStep({ otp, onBack }: { otp: ReturnType<typeof useEmailOtp>; onBack: () => void }) {
  const { challenge, code, setCode, error, verify, resend, secondsLeft, cooldown, expired, verifying, resending } = otp;
  if (!challenge) return null;
  const outOfResends = challenge.resends_left <= 0;
  const busy = verifying || resending;

  return (
    <div className="space-y-5" aria-live="polite">
      <p className="text-center text-sm text-muted-foreground">
        Enter the {OTP_LENGTH}-digit code we emailed to <strong className="text-foreground">{maskEmail(challenge.email)}</strong>
      </p>
      <FormError message={expired ? "This code has expired. Request a new one." : (error?.message ?? null)} />
      <OtpInput value={code} onChange={setCode} onComplete={verify} length={OTP_LENGTH} disabled={busy || expired} invalid={error?.kind === "invalid-code"} autoFocus />
      {!expired && <p className="text-center text-xs text-muted-foreground">Code expires in {clock(secondsLeft)}</p>}
      <Button type="button" className="w-full" loading={verifying} disabled={code.length < OTP_LENGTH || expired || resending} onClick={() => verify(code)}>
        Verify
      </Button>
      <div className="flex items-center justify-between text-sm">
        <button type="button" onClick={onBack} className="text-muted-foreground hover:text-foreground" disabled={busy}>
          Back
        </button>
        {outOfResends && expired ? (
          <span className="text-muted-foreground">Start again to get a new code</span>
        ) : (
          <button
            type="button"
            onClick={resend}
            disabled={cooldown > 0 || busy || outOfResends}
            className="inline-flex items-center gap-2 font-medium text-primary disabled:text-muted-foreground"
          >
            {resending && <Spinner />}
            {cooldown > 0 ? `Resend code in ${cooldown}s` : outOfResends ? "No resends left" : "Resend code"}
          </button>
        )}
      </div>
    </div>
  );
}
