"use client";

import Link from "next/link";
import { LayoutDashboard, LogOut } from "lucide-react";
import { DASHBOARD_BY_ROLE, ROUTES } from "@repo/config";
import { buttonClasses } from "@repo/ui/button";
import { Skeleton } from "@repo/ui/skeleton";
import { useLogoutController } from "../features/auth/controllers/use-logout-controller";
import { useAuth } from "../features/auth/providers/auth-provider";

export function UserMenu() {
  const { user, status } = useAuth();
  const { logout, pending } = useLogoutController();

  if (status === "loading") return <Skeleton className="h-9 w-32" />;

  if (!user) {
    return (
      <div className="flex items-center gap-2">
        <Link href={ROUTES.login} className={buttonClasses("ghost", "sm")}>
          Sign in
        </Link>
        <Link href={ROUTES.register} className={buttonClasses("primary", "sm")}>
          Sign up
        </Link>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2">
      <Link href={DASHBOARD_BY_ROLE[user.role_name]} className={buttonClasses("ghost", "sm")}>
        <LayoutDashboard className="size-4" />
        <span className="hidden sm:inline">{user.role_name === "admin" ? "Admin" : "My account"}</span>
      </Link>
      <button
        type="button"
        onClick={logout}
        disabled={pending}
        className={buttonClasses("outline", "sm")}
        aria-label="Sign out"
      >
        <LogOut className="size-4" />
        <span className="hidden sm:inline">Sign out</span>
      </button>
    </div>
  );
}
