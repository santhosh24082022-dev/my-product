"use client";

import { useEffect } from "react";
import Link from "next/link";
import { Minus, Plus, Trash2 } from "lucide-react";
import { ROUTES } from "@repo/config";
import { errorMessage, useOrdersAvailableCoupons, type CouponOfferOut } from "@repo/api-client";
import { Button, buttonClasses } from "@repo/ui/button";
import { Card } from "@repo/ui/card";
import { Input } from "@repo/ui/input";
import { Skeleton } from "@repo/ui/skeleton";
import { formatPrice } from "../../../lib/money";
import { useAuthGuard } from "../../auth/controllers/use-auth-guard";
import { ProductImage } from "../../catalog/views/ui";
import { useCartLines } from "../controllers/use-cart";
import { useCoupon } from "../controllers/use-coupon";
import { EmptyState, PageShell, Row } from "./ui";

const offerText = (o: CouponOfferOut) =>
  `${o.discount_type === "percent" ? `${o.value}% off` : `${formatPrice(o.value)} off`}${o.min_order > 0 ? ` over ${formatPrice(o.min_order)}` : ""}`;

/** Coupon box + price breakdown for the cart; the applied code carries over to checkout. */
function CartCoupon({ subtotal }: { subtotal: number }) {
  const c = useCoupon();
  const { coupon, setCoupon, setQuote, setError, quoteMutation } = c;
  const { mutate: requote } = quoteMutation;
  const offers = useOrdersAvailableCoupons().data ?? [];

  // Re-price whenever the cart total changes, and drop the code if it stopped being valid.
  useEffect(() => {
    if (!coupon) return;
    requote(
      { data: { coupon_code: coupon } },
      {
        onSuccess: (q) => { setQuote(q); setError(null); },
        onError: (e) => { setCoupon(null); setQuote(null); setError(errorMessage(e)); },
      },
    );
  }, [subtotal, coupon]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="space-y-1.5">
      {coupon ? (
        <div className="flex items-center justify-between rounded-lg bg-emerald-500/10 px-3 py-2 text-sm">
          <span><strong>{coupon}</strong> applied</span>
          <button type="button" onClick={c.remove} className="text-muted-foreground hover:underline">Remove</button>
        </div>
      ) : (
        <form onSubmit={(e) => { e.preventDefault(); c.apply(); }} className="flex gap-2">
          <Input aria-label="Coupon code" placeholder="Coupon code" value={c.input} onChange={(e) => c.setInput(e.target.value)} className="uppercase" />
          <Button type="submit" variant="outline" loading={c.applying} disabled={!c.input.trim()}>Apply</Button>
        </form>
      )}
      {!coupon && offers.length > 0 && (
        <ul className="flex flex-wrap gap-2 pt-1" aria-label="Available coupons">
          {offers.map((o) => (
            <li key={o.code}>
              <button type="button" onClick={() => c.apply(o.code)} disabled={c.applying}
                className="rounded-lg border border-dashed border-primary/60 px-2.5 py-1.5 text-left text-xs hover:bg-primary/10 disabled:opacity-50">
                <span className="block font-mono font-semibold">{o.code}</span>
                <span className="text-muted-foreground">{offerText(o)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {c.error && <p role="alert" className="text-sm text-destructive">{c.error}</p>}
      {coupon && c.quote && c.quote.discount > 0 && <Row label="Discount" value={`− ${formatPrice(c.quote.discount)}`} />}
    </div>
  );
}

const stepper = "grid size-8 place-items-center rounded-md border border-border hover:bg-muted disabled:pointer-events-none disabled:opacity-40";

export function CartView() {
  const { allowed } = useAuthGuard();
  const { cart, isPending, error, busy, setQuantity, remove, clear } = useCartLines();

  if (!allowed || isPending) return <PageShell title="Your cart"><Skeleton className="h-40" /></PageShell>;
  if (error || !cart) return <PageShell title="Your cart"><p className="text-sm text-destructive">We couldn&apos;t load your cart. Please refresh.</p></PageShell>;
  if (cart.items.length === 0)
    return (
      <PageShell title="Your cart">
        <EmptyState title="Your cart is empty" text="Add something you love and it will show up here." href={ROUTES.products} cta="Browse products" />
      </PageShell>
    );

  return (
    <PageShell title={`Your cart (${cart.item_count})`} wide>
      <div className="grid gap-6 lg:grid-cols-[1fr_22rem]">
        <ul className="space-y-3">
          {cart.items.map((l) => (
            <li key={l.product_id} className="flex gap-4 rounded-card border border-border bg-card p-3">
              <Link href={`${ROUTES.products}/${l.slug}`} className="shrink-0">
                <ProductImage src={l.image_url} alt={l.name} className="size-24 rounded-lg" />
              </Link>
              <div className="min-w-0 flex-1 space-y-2">
                <div className="flex items-start justify-between gap-3">
                  <Link href={`${ROUTES.products}/${l.slug}`} className="line-clamp-2 font-medium hover:underline">{l.name}</Link>
                  <button type="button" onClick={() => remove(l.product_id)} disabled={busy} aria-label={`Remove ${l.name}`} className="text-muted-foreground hover:text-destructive">
                    <Trash2 className="size-4" />
                  </button>
                </div>
                <div className="flex items-baseline gap-2 text-sm">
                  <span className="font-semibold">{formatPrice(l.unit_price)}</span>
                  {l.original_price !== l.unit_price && <span className="text-muted-foreground line-through">{formatPrice(l.original_price)}</span>}
                </div>
                {l.issue && <p role="alert" className="text-sm font-medium text-destructive">{l.issue}</p>}
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <button type="button" className={stepper} disabled={busy || l.quantity <= 1} onClick={() => setQuantity(l.product_id, l.quantity - 1)} aria-label="Decrease quantity"><Minus className="size-3.5" /></button>
                    <span className="w-8 text-center text-sm tabular-nums" aria-live="polite">{l.quantity}</span>
                    <button type="button" className={stepper} disabled={busy || l.quantity >= l.stock} onClick={() => setQuantity(l.product_id, l.quantity + 1)} aria-label="Increase quantity"><Plus className="size-3.5" /></button>
                  </div>
                  <span className="font-semibold">{formatPrice(l.unit_price * l.quantity)}</span>
                </div>
              </div>
            </li>
          ))}
          <li><button type="button" onClick={clear} disabled={busy} className="text-sm text-muted-foreground hover:text-destructive hover:underline">Empty cart</button></li>
        </ul>

        <Card className="h-fit space-y-3">
          <h2 className="font-semibold">Order summary</h2>
          <Row label="Subtotal" value={formatPrice(cart.subtotal)} />
          <CartCoupon subtotal={cart.subtotal} />
          <p className="text-xs text-muted-foreground">Shipping is calculated at checkout.</p>
          {cart.has_issues && <p role="alert" className="text-sm text-destructive">Fix the highlighted items to continue.</p>}
          {cart.has_issues ? (
            <button type="button" disabled className={buttonClasses("primary")}>Proceed to checkout</button>
          ) : (
            <Link href={ROUTES.checkout} className={buttonClasses("primary")}>Proceed to checkout</Link>
          )}
          <Link href={ROUTES.products} className="block text-center text-sm text-primary hover:underline">Continue shopping</Link>
        </Card>
      </div>
    </PageShell>
  );
}
