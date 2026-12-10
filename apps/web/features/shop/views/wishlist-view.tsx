"use client";

import { ROUTES } from "@repo/config";
import { Skeleton } from "@repo/ui/skeleton";
import { useAuthGuard } from "../../auth/controllers/use-auth-guard";
import { ProductCard } from "../../catalog/views/product-card";
import { useWishlist } from "../controllers/use-cart";
import { BACK_TO_ACCOUNT, EmptyState, PageShell } from "./ui";

export function WishlistView() {
  const { allowed } = useAuthGuard();
  const { items, isPending } = useWishlist();
  if (!allowed || isPending) return <PageShell title="Wishlist" wide back={BACK_TO_ACCOUNT}><Skeleton className="h-40" /></PageShell>;
  if (!items?.length)
    return (
      <PageShell title="Wishlist" wide back={BACK_TO_ACCOUNT}>
        <EmptyState title="Nothing saved yet" text="Tap the heart on any product to keep it here." href={ROUTES.products} cta="Browse products" />
      </PageShell>
    );
  return (
    <PageShell title={`Wishlist (${items.length})`} wide back={BACK_TO_ACCOUNT}>
      <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4">
        {items.map((p) => <ProductCard key={p.id} product={p} />)}
      </div>
    </PageShell>
  );
}
