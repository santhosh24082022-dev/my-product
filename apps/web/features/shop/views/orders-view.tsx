"use client";

import Link from "next/link";
import { ROUTES } from "@repo/config";
import { Skeleton } from "@repo/ui/skeleton";
import { formatPrice } from "../../../lib/money";
import { useAuthGuard } from "../../auth/controllers/use-auth-guard";
import { Pager, ProductImage } from "../../catalog/views/ui";
import { useOrderList } from "../controllers/use-orders";
import { BACK_TO_ACCOUNT, EmptyState, PageShell, StatusBadge } from "./ui";
import { shortId } from "../../../lib/ids";

export function OrdersView() {
  const { allowed } = useAuthGuard();
  const { data, isPending, error, page, setPage } = useOrderList();

  if (!allowed || isPending) return <PageShell title="My orders" back={BACK_TO_ACCOUNT}><Skeleton className="h-32" /></PageShell>;
  if (error || !data) return <PageShell title="My orders" back={BACK_TO_ACCOUNT}><p className="text-sm text-destructive">We couldn&apos;t load your orders. Please refresh.</p></PageShell>;
  if (data.total === 0)
    return <PageShell title="My orders" back={BACK_TO_ACCOUNT}><EmptyState title="No orders yet" text="When you place an order it will appear here." href={ROUTES.products} cta="Start shopping" /></PageShell>;

  return (
    <PageShell title="My orders" back={BACK_TO_ACCOUNT}>
      <ul className="space-y-3">
        {data.items.map((o) => (
          <li key={o.id}>
            <Link href={`${ROUTES.orders}/${o.id}`} className="flex items-center gap-4 rounded-card border border-border bg-card p-3 transition hover:shadow-md">
              <ProductImage src={o.preview_image} alt="" className="size-16 shrink-0 rounded-lg" />
              <div className="min-w-0 flex-1">
                <div className="font-medium">Order #{shortId(o.id)}</div>
                <div className="text-sm text-muted-foreground">
                  {new Date(o.created_at).toLocaleDateString(undefined, { dateStyle: "medium" })} · {o.item_count} {o.item_count === 1 ? "item" : "items"} · {o.payment_method === "cod" ? "Cash on delivery" : "Card"}
                </div>
              </div>
              <div className="text-right">
                <div className="font-semibold">{formatPrice(o.total)}</div>
                <StatusBadge status={o.status} />
              </div>
            </Link>
          </li>
        ))}
      </ul>
      <Pager page={page} pages={data.pages} onPage={setPage} />
    </PageShell>
  );
}
