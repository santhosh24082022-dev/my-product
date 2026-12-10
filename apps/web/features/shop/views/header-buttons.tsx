"use client";

import Link from "next/link";
import { Heart, ShoppingCart } from "lucide-react";
import { ROUTES } from "@repo/config";
import { cn } from "@repo/ui/cn";
import { useAuth } from "../../auth/providers/auth-provider";
import { useCart, useWishlist } from "../controllers/use-cart";

const icon = "relative grid size-9 place-items-center rounded-lg hover:bg-muted";

/** Header shortcuts. Hidden for signed-out visitors (cart and wishlist need an account). */
export function HeaderShopLinks() {
  const { user } = useAuth();
  const { count } = useCart();
  const wishlist = useWishlist();
  if (!user) return null;
  const saved = wishlist.items?.length ?? 0;
  return (
    <>
      <Link href={ROUTES.wishlist} className={icon} aria-label={`Wishlist, ${saved} saved`}>
        <Heart className="size-5" />
        {saved > 0 && <Badge n={saved} />}
      </Link>
      <Link href={ROUTES.cart} className={icon} aria-label={`Cart, ${count} items`}>
        <ShoppingCart className="size-5" />
        {count > 0 && <Badge n={count} />}
      </Link>
    </>
  );
}

function Badge({ n }: { n: number }) {
  return <span className="absolute -right-0.5 -top-0.5 grid min-w-4 place-items-center rounded-full bg-primary px-1 text-[10px] font-semibold leading-4 text-primary-foreground">{n > 99 ? "99+" : n}</span>;
}

/** Heart toggle for product cards and the product page. */
export function WishlistButton({ productId, className }: { productId: string; className?: string }) {
  const { has, toggle, busy } = useWishlist();
  const on = has(productId);
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={on ? "Remove from wishlist" : "Save to wishlist"}
      disabled={busy}
      onClick={(e) => { e.preventDefault(); e.stopPropagation(); toggle(productId); }}
      className={cn("grid size-9 place-items-center rounded-full bg-background/90 shadow-sm hover:bg-background", className)}
    >
      <Heart className={cn("size-5", on && "fill-destructive text-destructive")} />
    </button>
  );
}
