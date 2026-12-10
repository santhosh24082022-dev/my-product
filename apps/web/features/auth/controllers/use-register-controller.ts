"use client";

import { useCallback, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { errorMessage, useAuthRegister } from "@repo/api-client";
import { registerSchema, type RegisterValues } from "../schemas";
import { useEmailOtp } from "./use-email-otp";

/** Sign-up: details + password, then the code we email proves the address. The account exists only after that. */
export function useRegisterController() {
  const [error, setError] = useState<string | null>(null);
  const otp = useEmailOtp(useCallback((message: string) => setError(message), []));
  const register = useAuthRegister();
  const form = useForm<RegisterValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: { full_name: "", email: "", password: "", confirm: "" },
  });

  const submit = form.handleSubmit(({ full_name, email, password }) => {
    setError(null);
    register.mutate(
      { data: { full_name, email, password } },
      {
        onSuccess: (c) => {
          form.resetField("password");
          form.resetField("confirm");
          otp.begin(c);
        },
        onError: (e) => setError(errorMessage(e)),
      },
    );
  });

  return { form, otp, error, submit, startOver: otp.reset, busy: register.isPending || otp.verifying };
}
