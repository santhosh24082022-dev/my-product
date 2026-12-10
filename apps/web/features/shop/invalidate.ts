import type { QueryClient } from "@tanstack/react-query";

const SHOP = ["/api/v1/cart", "/api/v1/wishlist", "/api/v1/addresses", "/api/v1/orders", "/api/v1/checkout"];

/** Refresh cart/wishlist/address/order queries (React Query keys start with the request URL). */
export const invalidateShop = (qc: QueryClient, only?: string[]) =>
  qc.invalidateQueries({
    predicate: (q) => {
      const k = q.queryKey[0];
      return typeof k === "string" && (only ?? SHOP).some((p) => k.startsWith(p));
    },
  });

/** Stock changes when orders are placed or cancelled, so product data is stale too. */
export const invalidateStock = (qc: QueryClient) =>
  qc.invalidateQueries({ predicate: (q) => typeof q.queryKey[0] === "string" && (q.queryKey[0] as string).startsWith("/api/v1/catalog") });
