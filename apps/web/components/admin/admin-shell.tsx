"use client";

import Link from "next/link";
import { LayoutDashboard, LogOut, Package, ShoppingBag, Star, Tags, TicketPercent, Users } from "lucide-react";
import { usePathname } from "next/navigation";
import { ROUTES } from "@repo/config";
import { Skeleton } from "@repo/ui/skeleton";
import { useAuthGuard } from "../../features/auth/controllers/use-auth-guard";
import { useLogoutController } from "../../features/auth/controllers/use-logout-controller";
import { Brand } from "../brand";
import { ThemeToggle } from "../theme-toggle";

const NAV = [
  { href: ROUTES.admin, label: "Overview", icon: LayoutDashboard },
  { href: ROUTES.adminProducts, label: "Products", icon: Package },
  { href: ROUTES.adminCategories, label: "Categories", icon: Tags },
  { href: ROUTES.adminOrders, label: "Orders", icon: ShoppingBag },
  { href: ROUTES.adminUsers, label: "Users", icon: Users },
  { href: ROUTES.adminReviews, label: "Reviews", icon: Star },
  { href: ROUTES.adminCoupons, label: "Coupons", icon: TicketPercent },
];

export function AdminShell({ children }: { children: React.ReactNode }) {
  const { allowed, user } = useAuthGuard("admin");
  const { logout, pending } = useLogoutController();
  const pathname = usePathname();

  if (!allowed) {
    return (
      <div className="grid min-h-dvh place-items-center p-6">
        <div className="w-full max-w-sm space-y-3">
          <Skeleton className="h-6 w-1/2" />
          <Skeleton className="h-24 w-full" />
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[16rem_1fr]">
      <aside className="hidden border-r border-border bg-card p-4 lg:flex lg:flex-col">
        <div className="px-2 py-2">
          <Brand href={ROUTES.admin} />
        </div>
        <nav className="mt-6 flex-1 space-y-1">
          {NAV.map(({ href, label, icon: Icon }) => (
            <Link
              key={href}
              href={href}
              aria-current={href === ROUTES.admin ? pathname === href : pathname.startsWith(href) ? "page" : undefined}
              className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium hover:bg-muted ${(href === ROUTES.admin ? pathname === href : pathname.startsWith(href)) ? "bg-muted" : "text-muted-foreground"}`}
            >
              <Icon className="size-4" /> {label}
            </Link>
          ))}
        </nav>
      </aside>
      <div className="flex min-w-0 flex-col">
        <header className="flex h-16 items-center justify-between border-b border-border px-4 sm:px-6">
          <div className="lg:hidden">
            <Brand href={ROUTES.admin} />
          </div>
          <div className="ml-auto flex items-center gap-3">
            <span className="hidden text-sm text-muted-foreground sm:inline">{user?.full_name ?? user?.phone}</span>
            <ThemeToggle />
            <button
              type="button"
              onClick={logout}
              disabled={pending}
              className="inline-flex h-9 items-center gap-2 rounded-lg border border-border px-3 text-sm hover:bg-muted"
            >
              <LogOut className="size-4" /> Sign out
            </button>
          </div>
        </header>
        <main className="flex-1 p-4 sm:p-6">{children}</main>
      </div>
    </div>
  );
}
