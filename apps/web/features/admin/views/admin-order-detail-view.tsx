"use client";

import { useState } from "react";
import Link from "next/link";
import { ApiError } from "@repo/api-client";
import { ROUTES } from "@repo/config";
import { Button } from "@repo/ui/button";
import { Card } from "@repo/ui/card";
import { Input } from "@repo/ui/input";
import { Skeleton } from "@repo/ui/skeleton";
import { formatPrice } from "../../../lib/money";
import { ProductImage } from "../../catalog/views/ui";
import { AddressLines } from "../../shop/views/address-form";
import { Row, StatusBadge } from "../../shop/views/ui";
import { useAdminOrderDetail } from "../controllers/use-admin-orders";
import { shortId } from "../../../lib/ids";

const LABEL: Record<string, string> = { processing: "Start processing", shipped: "Mark shipped", delivered: "Mark delivered", cancelled: "Cancel order" };

export function AdminOrderDetailView({ orderId }: { orderId: string }) {
  const { order, isPending, error, updating, setStatus } = useAdminOrderDetail(orderId);
  const [note, setNote] = useState("");

  if (isPending) return <div className="space-y-4"><Skeleton className="h-8 w-1/3" /><Skeleton className="h-48" /></div>;
  if (error || !order) {
    return (
      <div className="space-y-2">
        <p className="text-sm text-muted-foreground">{error instanceof ApiError && error.status === 404 ? "Order not found." : "Couldn't load this order."}</p>
        <Link href={ROUTES.adminOrders} className="text-sm text-primary hover:underline">← All orders</Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">Order #{shortId(order.id)}</h1>
        <StatusBadge status={order.status} />
        <span className="text-sm text-muted-foreground">{new Date(order.created_at).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}</span>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_22rem]">
        <Card className="space-y-4">
          <ul className="space-y-3">
            {order.items.map((i) => (
              <li key={i.id} className="flex items-center gap-3 text-sm">
                <ProductImage src={i.image_url} alt="" className="size-12 shrink-0 rounded-md" />
                <div className="min-w-0 flex-1"><div className="font-medium">{i.name}</div><div className="text-xs text-muted-foreground">{i.sku} · {i.quantity} × {formatPrice(i.unit_price)}</div></div>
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
            <h2 className="text-sm font-semibold">Customer</h2>
            <div className="text-sm">{order.customer.full_name ?? "—"}<div className="text-muted-foreground">{order.customer.phone}{order.customer.email ? ` · ${order.customer.email}` : ""}</div></div>
            <h2 className="pt-2 text-sm font-semibold">Ship to</h2>
            <AddressLines a={order.address} />
            <h2 className="pt-2 text-sm font-semibold">Payment</h2>
            <p className="text-sm">{order.payment_method === "cod" ? "Cash on delivery" : "Card (Stripe)"} · <span className="capitalize">{order.payment_status}</span></p>
          </Card>

          <Card className="space-y-3 p-4">
            <h2 className="text-sm font-semibold">Update status</h2>
            {order.next_statuses.length === 0 ? (
              <p className="text-sm text-muted-foreground">This order is {order.status}; there is nothing more to do.</p>
            ) : (
              <>
                {order.payment_method === "stripe" && order.status === "pending" && <p className="text-xs text-muted-foreground">Waiting for the customer to pay. It becomes &quot;paid&quot; automatically.</p>}
                <Input aria-label="Note (optional, shown to the customer)" placeholder="Note (optional, customer sees it)" value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} />
                <div className="flex flex-wrap gap-2">
                  {order.next_statuses.map((s) => (
                    <Button key={s} variant={s === "cancelled" ? "destructive" : "primary"} size="sm" disabled={updating}
                      onClick={() => { if (s === "cancelled" && !window.confirm("Cancel this order? Stock is returned.")) return; setStatus(s, note.trim()); setNote(""); }}>
                      {LABEL[s] ?? s}
                    </Button>
                  ))}
                </div>
              </>
            )}
            {order.payment_method === "stripe" && order.status === "paid" && <p className="text-xs text-muted-foreground">Paid card orders can&apos;t be cancelled here; refund in the Stripe dashboard.</p>}
          </Card>

          <Card className="space-y-2 p-4">
            <h2 className="text-sm font-semibold">History</h2>
            <ol className="space-y-2 text-sm">
              {order.events.map((e) => (
                <li key={e.id}><span className="font-medium capitalize">{e.status}</span>{e.note && <span className="text-muted-foreground"> — {e.note}</span>}<div className="text-xs text-muted-foreground">{new Date(e.created_at).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}</div></li>
              ))}
            </ol>
          </Card>
        </div>
      </div>
      <Link href={ROUTES.adminOrders} className="inline-block text-sm text-primary hover:underline">← All orders</Link>
    </div>
  );
}
