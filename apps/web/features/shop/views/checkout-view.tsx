"use client";

import { useState } from "react";
import Link from "next/link";
import { ROUTES } from "@repo/config";
import { Button } from "@repo/ui/button";
import { Card } from "@repo/ui/card";
import { Input } from "@repo/ui/input";
import { Skeleton } from "@repo/ui/skeleton";
import { Spinner } from "@repo/ui/spinner";
import { cn } from "@repo/ui/cn";
import { formatPrice } from "../../../lib/money";
import { useAuthGuard } from "../../auth/controllers/use-auth-guard";
import { ProductImage } from "../../catalog/views/ui";
import { useCheckoutController } from "../controllers/use-checkout-controller";
import { AddressForm, AddressLines } from "./address-form";
import { EmptyState, PageShell, Row } from "./ui";
import { shortId } from "../../../lib/ids";

function Option({ checked, onChange, children, disabled }: { checked: boolean; onChange: () => void; children: React.ReactNode; disabled?: boolean }) {
  return (
    <label className={cn("flex cursor-pointer items-start gap-3 rounded-lg border p-3", checked ? "border-primary bg-primary/5" : "border-border", disabled && "cursor-not-allowed opacity-50")}>
      <input type="radio" className="mt-1 accent-[var(--primary)]" checked={checked} onChange={onChange} disabled={disabled} />
      <div className="min-w-0 flex-1">{children}</div>
    </label>
  );
}

export function CheckoutView() {
  const { allowed } = useAuthGuard();
  const c = useCheckoutController();
  const [adding, setAdding] = useState(false);

  // The cart empties the moment the order is placed. Don't flash "cart is empty" while we go to the new order.
  if (c.placedOrderId !== null)
    return (
      <PageShell title="Order placed">
        <div role="status" className="flex items-center gap-3 rounded-card border border-border p-6">
          <Spinner />
          <p className="text-sm text-muted-foreground">
            Thank you! Taking you to your order…{" "}
            <Link href={`${ROUTES.orders}/${c.placedOrderId}?placed=1`} className="font-medium text-primary hover:underline">View order #{shortId(c.placedOrderId)}</Link>
          </p>
        </div>
      </PageShell>
    );
  if (!allowed || c.cartPending || c.addressesPending) return <PageShell title="Checkout"><Skeleton className="h-64" /></PageShell>;
  if (!c.cart || c.cart.items.length === 0)
    return <PageShell title="Checkout"><EmptyState title="Your cart is empty" text="Add products before checking out." href={ROUTES.products} cta="Browse products" /></PageShell>;

  const showForm = adding || (c.addresses?.length ?? 0) === 0;

  return (
    <PageShell title="Checkout" wide>
      <div className="grid gap-6 lg:grid-cols-[1fr_24rem]">
        <div className="space-y-6">
          <Card className="space-y-4">
            <h2 className="font-semibold">1. Delivery address</h2>
            {!showForm && (
              <div className="space-y-2">
                {c.addresses?.map((a) => (
                  <Option key={a.id} checked={c.addressId === a.id} onChange={() => c.setAddressId(a.id)}>
                    <AddressLines a={a} />
                  </Option>
                ))}
                <button type="button" className="text-sm text-primary hover:underline" onClick={() => setAdding(true)}>+ Add a new address</button>
              </div>
            )}
            {showForm && (
              <AddressForm
                saving={c.addr.saving}
                onCancel={c.addresses?.length ? () => setAdding(false) : undefined}
                onSave={async (v) => {
                  const saved = await c.addr.save(v);
                  if (saved) { c.setAddressId(saved.id); setAdding(false); }
                }}
              />
            )}
          </Card>

          <Card className="space-y-3">
            <h2 className="font-semibold">2. Payment</h2>
            <Option checked={c.method === "cod"} onChange={() => c.setMethod("cod")}>
              <div className="text-sm font-medium">Cash on delivery</div>
              <div className="text-sm text-muted-foreground">Pay when your order arrives.</div>
            </Option>
            <Option checked={c.method === "stripe"} onChange={() => c.setMethod("stripe")} disabled={!c.stripeEnabled}>
              <div className="text-sm font-medium">Card, UPI &amp; netbanking</div>
              <div className="text-sm text-muted-foreground">{c.stripeEnabled ? "Secure payment on Stripe's page." : "Not available right now."}</div>
            </Option>
          </Card>
        </div>

        <Card className="h-fit space-y-4">
          <h2 className="font-semibold">Order summary</h2>
          <ul className="space-y-3">
            {c.cart.items.map((l) => (
              <li key={l.product_id} className="flex gap-3 text-sm">
                <ProductImage src={l.image_url} alt="" className="size-12 shrink-0 rounded-md" />
                <div className="min-w-0 flex-1">
                  <div className="line-clamp-1 font-medium">{l.name}</div>
                  <div className="text-muted-foreground">{l.quantity} × {formatPrice(l.unit_price)}</div>
                  {l.issue && <div role="alert" className="font-medium text-destructive">{l.issue}</div>}
                </div>
                <span className="font-medium">{formatPrice(l.line_total)}</span>
              </li>
            ))}
          </ul>

          <div className="space-y-1.5">
            {c.coupon ? (
              <div className="flex items-center justify-between rounded-lg bg-emerald-500/10 px-3 py-2 text-sm">
                <span><strong>{c.coupon}</strong> applied</span>
                <button type="button" onClick={c.removeCoupon} className="text-muted-foreground hover:underline">Remove</button>
              </div>
            ) : (
              <form onSubmit={(e) => { e.preventDefault(); c.applyCoupon(); }} className="flex gap-2">
                <Input aria-label="Coupon code" placeholder="Coupon code" value={c.couponInput} onChange={(e) => c.setCouponInput(e.target.value)} className="uppercase" />
                <Button type="submit" variant="outline" loading={c.applying} disabled={!c.couponInput.trim()}>Apply</Button>
              </form>
            )}
            {c.couponError && <p role="alert" className="text-sm text-destructive">{c.couponError}</p>}
          </div>

          {c.quote && (
            <div className="space-y-2">
              <Row label="Subtotal" value={formatPrice(c.quote.subtotal)} />
              {c.quote.discount > 0 && <Row label="Discount" value={`− ${formatPrice(c.quote.discount)}`} />}
              <Row label="Shipping" value={c.quote.shipping === 0 ? "Free" : formatPrice(c.quote.shipping)} />
              <Row label="Total" value={formatPrice(c.quote.total)} strong />
            </div>
          )}

          {c.cart.has_issues && <p role="alert" className="text-sm text-destructive">Some items are unavailable. <Link href={ROUTES.cart} className="underline">Update your cart</Link>.</p>}
          {c.addressId === null && <p className="text-sm text-muted-foreground">Add a delivery address to continue.</p>}
          <Button className="w-full" size="lg" onClick={c.placeOrder} disabled={!c.canPlace} loading={c.placing}>
            {c.method === "stripe" ? "Pay now" : "Place order"}
          </Button>
        </Card>
      </div>
    </PageShell>
  );
}
