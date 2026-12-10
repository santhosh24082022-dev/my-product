"use client";

import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ROUTES } from "@repo/config";
import { errorMessage, useAuthLogout } from "@repo/api-client";
import { useAuth } from "../providers/auth-provider";

export function useLogoutController() {
  const router = useRouter();
  const { setUser, signingOut } = useAuth();
  const mutation = useAuthLogout();

  function logout() {
    signingOut.current = true;
    mutation.mutate(undefined, {
      onSuccess: () => {
        setUser(null);
        router.replace(ROUTES.home);
        router.refresh();
      },
      onError: (e) => {
        signingOut.current = false;
        toast.error(errorMessage(e));
      },
    });
  }

  return { logout, pending: mutation.isPending };
}
