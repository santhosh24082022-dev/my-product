"use client";

import { useCallback } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCatalogListCategories, useCatalogListProducts, type CatalogListProductsSort } from "@repo/api-client";
import { PRODUCTS_PAGE_SIZE } from "@repo/config";
import { toMinor } from "../../../lib/money";

const SORTS = ["newest", "price_asc", "price_desc", "popular", "name"] as const;

/** The URL is the single source of truth for filters, so results are shareable and back/forward just work. */
export function useProductList() {
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();

  const q = sp.get("q") ?? "";
  const category = sp.get("category") ?? "";
  const sortParam = sp.get("sort") ?? "";
  const sort = (SORTS as readonly string[]).includes(sortParam) ? (sortParam as CatalogListProductsSort) : "newest";
  const min = sp.get("min") ?? "";
  const max = sp.get("max") ?? "";
  const inStock = sp.get("in_stock") === "1";
  const page = Math.max(1, Number(sp.get("page")) || 1);

  const categories = useCatalogListCategories();
  const list = useCatalogListProducts({
    q: q || undefined,
    category: category || undefined,
    sort,
    min_price: min ? (toMinor(min) ?? undefined) : undefined,
    max_price: max ? (toMinor(max) ?? undefined) : undefined,
    in_stock: inStock || undefined,
    page,
    page_size: PRODUCTS_PAGE_SIZE,
  });

  const update = useCallback(
    (changes: Record<string, string | null>, keepPage = false) => {
      const next = new URLSearchParams(sp.toString());
      for (const [k, v] of Object.entries(changes)) {
        if (v) next.set(k, v);
        else next.delete(k);
      }
      if (!keepPage) next.delete("page");
      const qs = next.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    },
    [router, pathname, sp],
  );

  const activeCategory = categories.data?.find((c) => c.slug === category);
  const filtersActive = Boolean(q || category || min || max || inStock);

  return {
    q, category, sort, min, max, inStock, page, list, categories: categories.data ?? [], activeCategory, filtersActive, update,
    clear: () => router.replace(pathname, { scroll: false }),
  };
}
