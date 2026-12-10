"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { ApiError, errorMessage, useAuthResendOtp, useAuthVerifyOtp, type ChallengeOut } from "@repo/api-client";
import { OTP_LENGTH } from "@repo/config";
import { postLoginPath } from "../../../lib/safe-next";
import { useAuth } from "../providers/auth-provider";

/** After these the emailed code (or the whole sign-in) is dead and the user has to begin again. */
const RESTART_CODES = new Set(["challenge_expired", "too_many_attempts", "resend_limit", "locked", "deactivated", "email_taken"]);

/**
 * Step two of sign-in and sign-up: the code we emailed. The server owns every rule (expiry, attempts, resend limits);
 * this hook only shows the countdowns it reports and sends the code back to be checked.
 */
export function useEmailOtp(onRestart: (message: string) => void) {
  const router = useRouter();
  const next = useSearchParams().get("next");
  const { setUser } = useAuth();
  const verifyMutation = useAuthVerifyOtp();
  const resendMutation = useAuthResendOtp();

  const [challenge, setChallenge] = useState<ChallengeOut | null>(null);
  const [code, setCode] = useState("");
  const [error, setError] = useState<{ kind: "invalid-code" | "expired" | "other"; message: string } | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [times, setTimes] = useState({ codeExpires: 0, resendAt: 0 });

  const begin = useCallback((c: ChallengeOut) => {
    const t = Date.now();
    setChallenge(c);
    setTimes({ codeExpires: t + c.expires_in * 1000, resendAt: t + c.resend_in * 1000 });
    setNow(t);
    setCode("");
    setError(null);
  }, []);

  // one ticking clock drives both countdowns
  useEffect(() => {
    if (!challenge) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [challenge]);

  const secondsLeft = Math.max(0, Math.ceil((times.codeExpires - now) / 1000));
  const cooldown = Math.max(0, Math.ceil((times.resendAt - now) / 1000));
  const expired = !!challenge && secondsLeft === 0;

  const fail = useCallback(
    (e: unknown) => {
      const apiCode = e instanceof ApiError ? e.code : undefined;
      if (apiCode && RESTART_CODES.has(apiCode)) {
        setChallenge(null);
        onRestart(errorMessage(e));
        return;
      }
      setCode("");
      setError({
        kind: apiCode === "invalid_code" ? "invalid-code" : apiCode === "code_expired" ? "expired" : "other",
        message: errorMessage(e),
      });
    },
    [onRestart],
  );

  const verify = useCallback(
    (value: string) => {
      if (value.length < OTP_LENGTH || verifyMutation.isPending || expired) return;
      setError(null);
      verifyMutation.mutate(
        { data: { code: value } },
        {
          onSuccess: (user) => {
            setUser(user);
            toast.success(challenge?.purpose === "register" ? "Account created" : `Welcome back, ${user.full_name ?? user.email}`);
            router.replace(postLoginPath(next, user.role_name));
            router.refresh();
          },
          onError: fail,
        },
      );
    },
    [verifyMutation, expired, setUser, challenge?.purpose, router, next, fail],
  );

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
    begin,
    reset: () => setChallenge(null),
    code,
    setCode,
    error,
    verify,
    resend,
    secondsLeft,
    cooldown,
    expired,
    verifying: verifyMutation.isPending,
    resending: resendMutation.isPending,
  };
}
