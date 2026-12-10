"use client";

import Link from "next/link";
import { useAdminDashboardOverview } from "@repo/api-client";
import { ROUTES } from "@repo/config";
import { Card } from "@repo/ui/card";
import { Skeleton } from "@repo/ui/skeleton";
import { formatPrice } from "../../../lib/money";
import { StatusBadge } from "../../shop/views/ui";
import { useAuth } from "../providers/auth-provider";
import { shortId } from "../../../lib/ids";

function Stat({ label, value, hint }: { label: string; value: string | number; hint?: string }) {
  return (
    <Card className="p-4">
      <div className="text-sm text-muted-foreground">{label}</div>
      <div className="mt-1 text-2xl font-semibold tabular-nums">{value}</div>
      {hint && <div className="text-xs text-muted-foreground">{hint}</div>}
    </Card>
  );
}

export function AdminOverview() {
  const { user } = useAuth();
  const { data, isPending, isError } = useAdminDashboardOverview({ query: { refetchInterval: 60_000 } });

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight">Welcome, {user?.full_name ?? "admin"}</h1>
      {isPending ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"><Skeleton className="h-24" /><Skeleton className="h-24" /><Skeleton className="h-24" /><Skeleton className="h-24" /></div>
      ) : isError || !data ? (
        <p role="alert" className="text-sm text-destructive">Couldn&apos;t load the dashboard. Please refresh.</p>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Stat label="Revenue" value={formatPrice(data.revenue)} hint={`${formatPrice(data.revenue_30d)} in the last 30 days`} />
            <Stat label="Orders" value={data.orders_total} hint={`${data.orders_pending} pending`} />
            <Stat label="Customers" value={data.customers} />
            <Stat label="Active products" value={data.products_active} />
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card className="space-y-3">
              <h2 className="font-semibold">Revenue, last 7 days</h2>
              <Bars days={data.last_7_days} />
              <p className="text-xs text-muted-foreground">Confirmed orders only (paid, processing, shipped, delivered).</p>
            </Card>
            <Card className="space-y-3">
              <h2 className="font-semibold">Orders by status</h2>
              {data.by_status.length === 0 ? <p className="text-sm text-muted-foreground">No orders yet.</p> : (
                <ul className="space-y-2">{data.by_status.map((s) => (
                  <li key={s.status} className="flex items-center justify-between text-sm"><StatusBadge status={s.status} /><span className="tabular-nums">{s.count}</span></li>
                ))}</ul>
              )}
            </Card>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card className="space-y-3">
              <div className="flex items-center justify-between"><h2 className="font-semibold">Recent orders</h2><Link href={ROUTES.adminOrders} className="text-sm text-primary hover:underline">View all</Link></div>
              {data.recent_orders.length === 0 ? <p className="text-sm text-muted-foreground">No orders yet.</p> : (
                <ul className="divide-y divide-border">{data.recent_orders.map((o) => (
                  <li key={o.id}>
                    <Link href={`${ROUTES.adminOrders}/${o.id}`} className="flex items-center justify-between gap-3 py-2 text-sm hover:bg-muted/50">
                      <span><span className="font-medium">#{shortId(o.id)}</span> <span className="text-muted-foreground">{o.customer.full_name ?? o.customer.phone}</span></span>
                      <span className="flex items-center gap-3"><span className="tabular-nums">{formatPrice(o.total)}</span><StatusBadge status={o.status} /></span>
                    </Link>
                  </li>
                ))}</ul>
              )}
            </Card>
            <Card className="space-y-3">
              <div className="flex items-center justify-between"><h2 className="font-semibold">Low stock</h2><Link href={ROUTES.adminProducts} className="text-sm text-primary hover:underline">Products</Link></div>
              {data.low_stock.length === 0 ? <p className="text-sm text-muted-foreground">Everything is well stocked.</p> : (
                <ul className="divide-y divide-border">{data.low_stock.map((p) => (
                  <li key={p.id}>
                    <Link href={`${ROUTES.adminProducts}/${p.id}`} className="flex items-center justify-between py-2 text-sm hover:bg-muted/50">
                      <span>{p.name} <span className="text-xs text-muted-foreground">{p.sku}</span></span>
                      <span className={p.stock === 0 ? "font-medium text-destructive" : "text-amber-600 dark:text-amber-400"}>{p.stock === 0 ? "Out of stock" : `${p.stock} left`}</span>
                    </Link>
                  </li>
                ))}</ul>
              )}
            </Card>
          </div>
        </>
      )}
    </div>
  );
}

function Bars({ days }: { days: { date: string; revenue: number; orders: number }[] }) {
  const max = Math.max(1, ...days.map((d) => d.revenue));
  return (
    <ul className="flex h-40 items-end gap-2" aria-label="Revenue per day">
      {days.map((d) => (
        <li key={d.date} className="flex h-full flex-1 flex-col items-center justify-end gap-1" title={`${d.date}: ${formatPrice(d.revenue)} from ${d.orders} orders`}>
          <div className="w-full rounded-t bg-primary/80" style={{ height: `${(d.revenue / max) * 100}%`, minHeight: d.revenue ? 4 : 1 }} />
          <span className="text-[10px] text-muted-foreground">{new Date(`${d.date}T00:00:00`).toLocaleDateString(undefined, { weekday: "short" })}</span>
        </li>
      ))}
    </ul>
  );
}
