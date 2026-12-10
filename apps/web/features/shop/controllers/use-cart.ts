"use client";

import { usePathname, useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  errorMessage,
  useCartAddItem,
  useCartAddWishlist,
  useCartClearCart,
  useCartGetCart,
  useCartGetWishlist,
  useCartRemoveItem,
  useCartRemoveWishlist,
  useCartSetQuantity,
} from "@repo/api-client";
import { ROUTES } from "@repo/config";
import { useAuth } from "../../auth/providers/auth-provider";
import { invalidateShop } from "../invalidate";

/** Cart data for the header badge, product pages and the cart screen. Signed-out visitors simply have no cart. */
export function useCart() {
  const { status } = useAuth();
  const enabled = status === "authenticated";
  const cart = useCartGetCart({ query: { enabled } });
  return { cart: cart.data, isPending: enabled && cart.isPending, error: cart.error, count: cart.data?.item_count ?? 0 };
}

/** Redirects signed-out visitors to sign in (and back) before a cart/wishlist action. */
function useRequireLogin() {
  const { status } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  return () => {
    if (status === "authenticated") return true;
    if (status === "unauthenticated") router.push(`${ROUTES.login}?next=${encodeURIComponent(pathname)}`);
    return false;
  };
}

export function useAddToCart() {
  const qc = useQueryClient();
  const requireLogin = useRequireLogin();
  const add = useCartAddItem();
  return {
    pending: add.isPending,
    addToCart: (productId: number, quantity = 1) => {
      if (!requireLogin()) return;
      add.mutate(
        { data: { product_id: productId, quantity } },
        {
          onSuccess: () => {
            toast.success("Added to cart");
            invalidateShop(qc, ["/api/v1/cart"]);
          },
          onError: (e) => toast.error(errorMessage(e)),
        },
      );
    },
  };
}

export function useCartLines() {
  const qc = useQueryClient();
  const { cart, isPending, error } = useCart();
  const done = () => invalidateShop(qc, ["/api/v1/cart"]);
  const onError = (e: unknown) => {
    toast.error(errorMessage(e));
    done(); // the cart may have changed under us (stock, price): show the truth
  };
  const setQty = useCartSetQuantity();
  const remove = useCartRemoveItem();
  const clear = useCartClearCart();
  return {
    cart,
    isPending,
    error,
    busy: setQty.isPending || remove.isPending || clear.isPending,
    setQuantity: (productId: number, quantity: number) =>
      setQty.mutate({ productId, data: { quantity } }, { onSuccess: done, onError }),
    remove: (productId: number) => remove.mutate({ productId }, { onSuccess: done, onError }),
    clear: () => clear.mutate(undefined, { onSuccess: done, onError }),
  };
}

export function useWishlist() {
  const qc = useQueryClient();
  const { status } = useAuth();
  const requireLogin = useRequireLogin();
  const list = useCartGetWishlist({ query: { enabled: status === "authenticated" } });
  const add = useCartAddWishlist();
  const remove = useCartRemoveWishlist();
  const done = () => invalidateShop(qc, ["/api/v1/wishlist"]);
  const ids = new Set(list.data?.product_ids ?? []);
  return {
    items: list.data?.items,
    isPending: status === "authenticated" && list.isPending,
    has: (id: number) => ids.has(id),
    busy: add.isPending || remove.isPending,
    toggle: (productId: number) => {
      if (!requireLogin()) return;
      const opts = { onSuccess: done, onError: (e: unknown) => toast.error(errorMessage(e)) };
      if (ids.has(productId)) remove.mutate({ productId }, opts);
      else add.mutate({ productId }, { ...opts, onSuccess: () => { toast.success("Saved to wishlist"); done(); } });
    },
  };
}
