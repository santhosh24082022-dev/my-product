"use client";

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { errorMessage, useAdminCatalogDeleteProduct, useAdminCatalogListCategories, useAdminCatalogListProducts, type ProductOut } from "@repo/api-client";
import { invalidateCatalog } from "../invalidate";

export type StatusFilter = "" | "active" | "inactive" | "out_of_stock";

export function useAdminProducts() {
  const qc = useQueryClient();
  const [q, setQ] = useState("");
  const [applied, setApplied] = useState("");
  const [status, setStatus] = useState<StatusFilter>("");
  const [categoryId, setCategoryId] = useState("");
  const [page, setPage] = useState(1);
  const categories = useAdminCatalogListCategories();
  const list = useAdminCatalogListProducts({
    q: applied || undefined,
    status: status || undefined,
    category_id: categoryId ? Number(categoryId) : undefined,
    page,
  });
  const remove = useAdminCatalogDeleteProduct();

  function del(p: ProductOut) {
    if (!window.confirm(`Delete "${p.name}"? This can't be undone.`)) return;
    remove.mutate(
      { productId: p.id },
      {
        onSuccess: () => {
          toast.success("Product deleted");
          void invalidateCatalog(qc);
        },
        onError: (e) => toast.error(errorMessage(e)),
      },
    );
  }

  return {
    list, categories: categories.data ?? [], q, setQ, status, categoryId, page, setPage, del,
    search: () => { setApplied(q.trim()); setPage(1); },
    setStatus: (s: StatusFilter) => { setStatus(s); setPage(1); },
    setCategoryId: (c: string) => { setCategoryId(c); setPage(1); },
  };
}
