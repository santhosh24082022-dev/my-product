"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import {
  ApiError,
  errorMessage,
  useAuthForgotPassword,
  useAuthResendOtp,
  useAuthResetPassword,
  type ChallengeOut,
} from "@repo/api-client";
import { OTP_LENGTH, ROUTES } from "@repo/config";
import { forgotSchema, resetSchema, type ForgotValues, type ResetValues } from "../schemas";

/** After these the emailed code is dead and the user has to ask for a new one from the start. */
const RESTART_CODES = new Set(["challenge_expired", "too_many_attempts", "resend_limit"]);

/**
 * Forgot password: (1) email → we mail a code, (2) code + new password → the server checks both and changes the password.
 * The server owns every rule (expiry, attempts, resends); this hook just shows what it reports.
 */
export function useForgotPasswordController() {
  const router = useRouter();
  const forgotMutation = useAuthForgotPassword();
  const resetMutation = useAuthResetPassword();
  const resendMutation = useAuthResendOtp();

  const [challenge, setChallenge] = useState<ChallengeOut | null>(null);
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [codeInvalid, setCodeInvalid] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [times, setTimes] = useState({ codeExpires: 0, resendAt: 0 });

  const emailForm = useForm<ForgotValues>({ resolver: zodResolver(forgotSchema), defaultValues: { email: "" } });
  const resetForm = useForm<ResetValues>({ resolver: zodResolver(resetSchema), defaultValues: { new_password: "", confirm: "" } });

  const begin = useCallback((c: ChallengeOut) => {
    const t = Date.now();
    setChallenge(c);
    setTimes({ codeExpires: t + c.expires_in * 1000, resendAt: t + c.resend_in * 1000 });
    setNow(t);
    setCode("");
    setError(null);
    setCodeInvalid(false);
  }, []);

  useEffect(() => {
    if (!challenge) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [challenge]);

  const secondsLeft = Math.max(0, Math.ceil((times.codeExpires - now) / 1000));
  const cooldown = Math.max(0, Math.ceil((times.resendAt - now) / 1000));
  const expired = !!challenge && secondsLeft === 0;

  const fail = useCallback((e: unknown) => {
    const apiCode = e instanceof ApiError ? e.code : undefined;
    if (apiCode && RESTART_CODES.has(apiCode)) {
      setChallenge(null);
      setError(errorMessage(e));
      return;
    }
    setCode("");
    setCodeInvalid(apiCode === "invalid_code");
    setError(errorMessage(e));
  }, []);

  const sendCode = emailForm.handleSubmit((values) => {
    setError(null);
    forgotMutation.mutate({ data: values }, { onSuccess: begin, onError: (e) => setError(errorMessage(e)) });
  });

  const submitReset = resetForm.handleSubmit((values) => {
    if (code.length < OTP_LENGTH) {
      setCodeInvalid(true);
      setError(`Enter the ${OTP_LENGTH}-digit code from your email.`);
      return;
    }
    setError(null);
    setCodeInvalid(false);
    resetMutation.mutate(
      { data: { code, new_password: values.new_password } },
      {
        onSuccess: () => {
          toast.success("Password changed. Please sign in.");
          router.replace(ROUTES.login);
        },
        onError: fail,
      },
    );
  });

  const resend = useCallback(() => {
    if (cooldown > 0 || resendMutation.isPending) return;
    setError(null);
    resendMutation.mutate(undefined, {
      onSuccess: (c) => {
        begin(c);
        toast.success("We sent you a new code");
      },
      onError: fail,
    });
  }, [cooldown, resendMutation, begin, fail]);

  return {
    challenge,
    emailForm,
    resetForm,
    sendCode,
    submitReset,
    code,
    setCode: (v: string) => {
      setCode(v);
      setCodeInvalid(false);
    },
    codeInvalid,
    error,
    resend,
    startOver: () => {
      setChallenge(null);
      setError(null);
      resetForm.reset();
    },
    secondsLeft,
    cooldown,
    expired,
    sending: forgotMutation.isPending,
    resetting: resetMutation.isPending,
    resending: resendMutation.isPending,
  };
}
