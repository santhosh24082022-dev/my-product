"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { DASHBOARD_BY_ROLE, ROUTES } from "@repo/config";
import type { RoleName } from "@repo/types";
import { useAuth } from "../providers/auth-provider";

/**
 * Client-side backstop for protected screens (proxy.ts is the first line, the API is the real one).
 * Returns true once the visitor is confirmed allowed to see the page.
 */
export function useAuthGuard(role?: RoleName) {
  const { user, status, signingOut } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const allowed = status === "authenticated" && (!role || user?.role_name === role);

  useEffect(() => {
    if (status === "unauthenticated") {
      if (signingOut.current) return;
      const login = role === "admin" ? ROUTES.adminLogin : ROUTES.login;
      router.replace(`${login}?next=${encodeURIComponent(pathname)}`);
    } else if (status === "authenticated" && user && role && user.role_name !== role) {
      router.replace(DASHBOARD_BY_ROLE[user.role_name]);
    }
  }, [status, user, role, pathname, router, signingOut]);

  return { allowed, user, loading: status === "loading" };
}
