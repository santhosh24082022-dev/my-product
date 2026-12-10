"use client";

import { useCallback, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { errorMessage, useAuthLogin } from "@repo/api-client";
import { loginSchema, type LoginValues } from "../schemas";
import { useEmailOtp } from "./use-email-otp";

/** Sign-in for customers and admins: email + password, then the code we email. No session until the code checks out. */
export function useLoginController() {
  const [error, setError] = useState<string | null>(null);
  const otp = useEmailOtp(useCallback((message: string) => setError(message), []));
  const login = useAuthLogin();
  const form = useForm<LoginValues>({ resolver: zodResolver(loginSchema), defaultValues: { email: "", password: "" } });

  const submit = form.handleSubmit((values) => {
    setError(null);
    login.mutate(
      { data: values },
      {
        onSuccess: (c) => {
          form.resetField("password"); // never keep the password around once the server has checked it
          otp.begin(c);
        },
        onError: (e) => setError(errorMessage(e)),
      },
    );
  });

  return { form, otp, error, submit, startOver: otp.reset, busy: login.isPending || otp.verifying };
}
