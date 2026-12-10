"use client";

import Link from "next/link";
import { ROUTES } from "@repo/config";
import { Card } from "@repo/ui/card";
import { Input } from "@repo/ui/input";
import { Select } from "@repo/ui/select";
import { Skeleton } from "@repo/ui/skeleton";
import { formatPrice } from "../../../lib/money";
import { Pager } from "../../catalog/views/ui";
import { StatusBadge } from "../../shop/views/ui";
import { useAdminOrderList } from "../controllers/use-admin-orders";
import { shortId } from "../../../lib/ids";

export const ORDER_STATUSES = ["pending", "paid", "processing", "shipped", "delivered", "cancelled"] as const;

export function AdminOrdersView() {
  const { list, q, setQ, status, setStatus, page, setPage, search } = useAdminOrderList();
  const data = list.data;
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight">Orders</h1>
      <form onSubmit={(e) => { e.preventDefault(); search(); }} className="flex flex-col gap-2 sm:flex-row">
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Order #, name, phone or email" aria-label="Search orders" className="sm:max-w-xs" />
        <Select aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">Any status</option>
          {ORDER_STATUSES.map((s) => <option key={s} value={s} className="capitalize">{s}</option>)}
        </Select>
        <button type="submit" className="h-10 rounded-lg border border-border px-4 text-sm hover:bg-muted">Search</button>
      </form>
      <Card className="overflow-x-auto p-0">
        {list.isPending ? (
          <div className="space-y-2 p-4"><Skeleton className="h-12" /><Skeleton className="h-12" /><Skeleton className="h-12" /></div>
        ) : list.isError ? (
          <p role="alert" className="p-6 text-sm text-destructive">Couldn&apos;t load orders. Try again.</p>
        ) : data && data.items.length === 0 ? (
          <p className="p-6 text-sm text-muted-foreground">No orders match.</p>
        ) : (
          <table className="w-full text-left text-sm">
            <thead className="border-b border-border text-muted-foreground">
              <tr>
                <th className="px-4 py-3 font-medium">Order</th><th className="px-4 py-3 font-medium">Customer</th>
                <th className="px-4 py-3 font-medium">Date</th><th className="px-4 py-3 font-medium">Payment</th>
                <th className="px-4 py-3 font-medium">Total</th><th className="px-4 py-3 font-medium">Status</th>
              </tr>
            </thead>
            <tbody>
              {data?.items.map((o) => (
                <tr key={o.id} className="border-b border-border last:border-0 hover:bg-muted/50">
                  <td className="px-4 py-3"><Link href={`${ROUTES.adminOrders}/${o.id}`} className="font-medium text-primary hover:underline">#{shortId(o.id)}</Link><div className="text-xs text-muted-foreground">{o.item_count} {o.item_count === 1 ? "item" : "items"}</div></td>
                  <td className="px-4 py-3"><div>{o.customer.full_name ?? "—"}</div><div className="text-xs text-muted-foreground">{o.customer.phone ?? o.customer.email}</div></td>
                  <td className="whitespace-nowrap px-4 py-3 text-muted-foreground">{new Date(o.created_at).toLocaleDateString(undefined, { dateStyle: "medium" })}</td>
                  <td className="px-4 py-3 text-muted-foreground">{o.payment_method === "cod" ? "COD" : "Card"} · {o.payment_status}</td>
                  <td className="px-4 py-3 font-medium">{formatPrice(o.total)}</td>
                  <td className="px-4 py-3"><StatusBadge status={o.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
      {data && <Pager page={page} pages={data.pages} onPage={setPage} />}
    </div>
  );
}
