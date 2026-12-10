"use client";

import { useState } from "react";
import { Minus, Plus } from "lucide-react";
import { Button } from "@repo/ui/button";
import { useAddToCart, useCart } from "../controllers/use-cart";

/** Quantity picker + button for the product page. Caps at what's in stock minus what's already in the cart. */
export function AddToCart({ productId, stock }: { productId: number; stock: number }) {
  const [qty, setQty] = useState(1);
  const { addToCart, pending } = useAddToCart();
  const { cart } = useCart();
  const inCart = cart?.items.find((i) => i.product_id === productId)?.quantity ?? 0;
  const room = Math.max(0, stock - inCart);

  if (stock <= 0) return <Button disabled className="w-full sm:w-auto">Out of stock</Button>;
  if (room === 0) return <Button disabled className="w-full sm:w-auto">All {stock} available are in your cart</Button>;
  const q = Math.min(qty, room);
  const step = "grid size-9 place-items-center rounded-md border border-border hover:bg-muted disabled:pointer-events-none disabled:opacity-40";
  return (
    <div className="flex flex-wrap items-center gap-3">
      <div className="flex items-center gap-2">
        <button type="button" className={step} onClick={() => setQty(Math.max(1, q - 1))} disabled={q <= 1} aria-label="Decrease quantity"><Minus className="size-4" /></button>
        <span className="w-8 text-center tabular-nums" aria-live="polite">{q}</span>
        <button type="button" className={step} onClick={() => setQty(Math.min(room, q + 1))} disabled={q >= room} aria-label="Increase quantity"><Plus className="size-4" /></button>
      </div>
      <Button onClick={() => { addToCart(productId, q); setQty(1); }} disabled={pending} className="flex-1 sm:flex-none">
        {pending ? "Adding…" : "Add to cart"}
      </Button>
      {inCart > 0 && <span className="text-sm text-muted-foreground">{inCart} in your cart</span>}
    </div>
  );
}
