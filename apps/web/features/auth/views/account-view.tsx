"use client";

import Link from "next/link";
import { ROUTES } from "@repo/config";
import { Card } from "@repo/ui/card";
import { Skeleton } from "@repo/ui/skeleton";
import { useAuthGuard } from "../controllers/use-auth-guard";

export function AccountView() {
  const { allowed, user } = useAuthGuard("user");

  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-10 sm:px-6">
      <h1 className="text-2xl font-semibold tracking-tight">My account</h1>
      <Card>
        {allowed && user ? (
          <dl className="grid gap-4 sm:grid-cols-2">
            <div>
              <dt className="text-sm text-muted-foreground">Name</dt>
              <dd className="font-medium">{user.full_name}</dd>
            </div>
            <div>
              <dt className="text-sm text-muted-foreground">Email</dt>
              <dd className="font-medium">{user.email ?? "—"}</dd>
            </div>
            {user.phone && (
              <div>
                <dt className="text-sm text-muted-foreground">Mobile</dt>
                <dd className="font-medium">{user.phone}</dd>
              </div>
            )}
          </dl>
        ) : (
          <div className="space-y-3">
            <Skeleton className="h-4 w-1/3" />
            <Skeleton className="h-4 w-1/2" />
          </div>
        )}
      </Card>
      <nav className="grid gap-3 sm:grid-cols-3" aria-label="Account sections">
        {[
          { href: ROUTES.orders, title: "My orders", text: "Track and review purchases" },
          { href: ROUTES.wishlist, title: "Wishlist", text: "Products you've saved" },
          { href: ROUTES.addresses, title: "Addresses", text: "Where we deliver" },
        ].map((l) => (
          <Link key={l.href} href={l.href} className="rounded-card border border-border bg-card p-4 transition hover:shadow-md">
            <div className="font-medium">{l.title}</div>
            <div className="text-sm text-muted-foreground">{l.text}</div>
          </Link>
        ))}
      </nav>
    </div>
  );
}
