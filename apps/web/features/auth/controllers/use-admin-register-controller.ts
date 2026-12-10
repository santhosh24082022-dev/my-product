"use client";

import { useCallback, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { errorMessage, useAuthRegisterAdmin } from "@repo/api-client";
import { adminRegisterSchema, type AdminRegisterValues } from "../schemas";
import { useEmailOtp } from "./use-email-otp";

/** Admin sign-up: details + the server's admin code, then the emailed code proves the address. */
export function useAdminRegisterController() {
  const [error, setError] = useState<string | null>(null);
  const otp = useEmailOtp(useCallback((message: string) => setError(message), []));
  const register = useAuthRegisterAdmin();
  const form = useForm<AdminRegisterValues>({
    resolver: zodResolver(adminRegisterSchema),
    defaultValues: { full_name: "", email: "", password: "", confirm: "", admin_code: "" },
  });

  const submit = form.handleSubmit(({ full_name, email, password, admin_code }) => {
    setError(null);
    register.mutate(
      { data: { full_name, email, password, admin_code } },
      {
        onSuccess: (c) => {
          form.resetField("password");
          form.resetField("confirm");
          form.resetField("admin_code");
          otp.begin(c);
        },
        onError: (e) => setError(errorMessage(e)),
      },
    );
  });

  return { form, otp, error, submit, startOver: otp.reset, busy: register.isPending || otp.verifying };
}
