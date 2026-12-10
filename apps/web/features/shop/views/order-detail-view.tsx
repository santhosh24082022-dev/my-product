"use client";

import Link from "next/link";
import { ApiError } from "@repo/api-client";
import { ROUTES } from "@repo/config";
import { Button } from "@repo/ui/button";
import { Card } from "@repo/ui/card";
import { Skeleton } from "@repo/ui/skeleton";
import { formatPrice } from "../../../lib/money";
import { useAuthGuard } from "../../auth/controllers/use-auth-guard";
import { ProductImage } from "../../catalog/views/ui";
import { useOrderDetail } from "../controllers/use-orders";
import { AddressLines } from "./address-form";
import { PageShell, Row, StatusBadge } from "./ui";
import { shortId } from "../../../lib/ids";

export function OrderDetailView({ orderId }: { orderId: string }) {
  const { allowed } = useAuthGuard();
  const d = useOrderDetail(orderId);
  const { order } = d;

  if (!allowed || d.isPending) return <PageShell title={`Order #${shortId(orderId)}`} back={{ href: ROUTES.orders, label: "My orders" }}><Skeleton className="h-48" /></PageShell>;
  if (d.error || !order) {
    const missing = d.error instanceof ApiError && d.error.status === 404;
    return (
      <PageShell title="Order">
        <p className="text-sm text-muted-foreground">{missing ? "We couldn't find that order." : "We couldn't load this order. Please refresh."}</p>
        <Link href={ROUTES.orders} className="text-sm text-primary hover:underline">Back to my orders</Link>
      </PageShell>
    );
  }

  const unpaidCard = order.payment_method === "stripe" && order.status === "pending";
  return (
    <PageShell title={`Order #${shortId(order.id)}`} back={{ href: ROUTES.orders, label: "My orders" }}>
      {d.placed && <div role="status" className="rounded-lg bg-emerald-500/10 p-3 text-sm text-emerald-700 dark:text-emerald-400">Thank you! Your order has been placed.</div>}
      {d.confirmingPayment && <div role="status" className="rounded-lg bg-muted p-3 text-sm">Confirming your payment…</div>}
      {unpaidCard && !d.confirmingPayment && <div role="status" className="rounded-lg bg-amber-500/10 p-3 text-sm text-amber-700 dark:text-amber-400">Payment hasn&apos;t completed yet. If you already paid, this updates in a moment; otherwise you can cancel and order again.</div>}

      <div className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
        <StatusBadge status={order.status} />
        <span>Placed {new Date(order.created_at).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}</span>
        <span>· {order.payment_method === "cod" ? "Cash on delivery" : `Card (${order.payment_status})`}</span>
      </div>

      <div className="grid gap-6 md:grid-cols-[1fr_20rem]">
        <Card className="space-y-4">
          <ul className="space-y-3">
            {order.items.map((i) => (
              <li key={i.id} className="flex items-center gap-3 text-sm">
                <ProductImage src={i.image_url} alt="" className="size-14 shrink-0 rounded-md" />
                <div className="min-w-0 flex-1">
                  <div className="font-medium">{i.name}</div>
                  <div className="text-muted-foreground">{i.quantity} × {formatPrice(i.unit_price)}</div>
                </div>
                <span className="font-medium">{formatPrice(i.unit_price * i.quantity)}</span>
              </li>
            ))}
          </ul>
          <div className="space-y-2 border-t border-border pt-3">
            <Row label="Subtotal" value={formatPrice(order.subtotal)} />
            {order.discount > 0 && <Row label={`Discount${order.coupon_code ? ` (${order.coupon_code})` : ""}`} value={`− ${formatPrice(order.discount)}`} />}
            <Row label="Shipping" value={order.shipping === 0 ? "Free" : formatPrice(order.shipping)} />
            <Row label="Total" value={formatPrice(order.total)} strong />
          </div>
        </Card>

        <div className="space-y-4">
          <Card className="space-y-2 p-4">
            <h2 className="text-sm font-semibold">Delivery address</h2>
            <AddressLines a={order.address} />
          </Card>
          <Card className="space-y-2 p-4">
            <h2 className="text-sm font-semibold">Order history</h2>
            <ol className="space-y-2 text-sm">
              {order.events.map((e) => (
                <li key={e.id}>
                  <span className="font-medium capitalize">{e.status}</span>
                  {e.note && <span className="text-muted-foreground"> — {e.note}</span>}
                  <div className="text-xs text-muted-foreground">{new Date(e.created_at).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}</div>
                </li>
              ))}
            </ol>
          </Card>
          {order.status === "pending" && (
            <Button variant="outline" className="w-full" loading={d.cancelling} onClick={() => { if (window.confirm("Cancel this order?")) d.cancel(); }}>Cancel order</Button>
          )}
        </div>
      </div>
      <Link href={ROUTES.orders} className="text-sm text-primary hover:underline">← All orders</Link>
    </PageShell>
  );
}
