import type { QueryClient } from "@tanstack/react-query";

/** After any catalog change, refresh every cached catalog/admin-catalog query (keys start with the request URL). */
export const invalidateCatalog = (qc: QueryClient) =>
  qc.invalidateQueries({
    predicate: (q) => {
      const k = q.queryKey[0];
      return typeof k === "string" && (k.startsWith("/api/v1/admin/products") || k.startsWith("/api/v1/admin/categories") || k.startsWith("/api/v1/catalog"));
    },
  });
