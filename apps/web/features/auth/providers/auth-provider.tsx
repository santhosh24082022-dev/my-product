"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, type RefObject } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { getAuthMeQueryKey, setUnauthorizedHandler, useAuthMe, type UserOut } from "@repo/api-client";

type Status = "loading" | "authenticated" | "unauthenticated";

interface AuthContextValue {
  user: UserOut | null;
  status: Status;
  /** Put a freshly signed-in user into the cache (or null to sign out locally). */
  setUser: (user: UserOut | null) => void;
  /** True while the user is deliberately signing out, so page guards don't redirect to the login screen. */
  signingOut: RefObject<boolean>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient();
  const signingOut = useRef(false);

  // The session lives in an httpOnly cookie; `me` restores it on page load. The cache entry IS the auth state.
  const me = useAuthMe({ query: { retry: false, staleTime: Infinity } });
  const user: UserOut | null = me.data ?? null;
  const status: Status = me.isPending ? "loading" : user ? "authenticated" : "unauthenticated";

  const setUser = useCallback(
    (u: UserOut | null) => {
      if (u) signingOut.current = false;
      else queryClient.removeQueries({ predicate: (q) => q.queryKey[0] !== getAuthMeQueryKey()[0] }); // drop user-scoped data
      queryClient.setQueryData<UserOut | null>(getAuthMeQueryKey(), u);
    },
    [queryClient],
  );

  // Interceptor: any authenticated request that comes back 401 means the session expired or was revoked.
  useEffect(() => {
    setUnauthorizedHandler(() => {
      if (signingOut.current) return;
      setUser(null);
      toast.error("Your session has expired. Please sign in again.");
    });
    return () => setUnauthorizedHandler(undefined);
  }, [setUser]);

  const value = useMemo<AuthContextValue>(() => ({ user, status, setUser, signingOut }), [user, status, setUser]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}
