"use client";

import { useEffect, useState } from "react";
import { Input } from "@repo/ui/input";
import { Select } from "@repo/ui/select";
import { useProductList } from "../controllers/use-product-list";
import { ProductCard, ProductGridSkeleton } from "./product-card";
import { Checkbox, Pager } from "./ui";

export function ProductsView() {
  const { q, category, sort, min, max, inStock, page, list, categories, activeCategory, filtersActive, update, clear } = useProductList();
  const [range, setRange] = useState({ min, max });
  useEffect(() => setRange({ min, max }), [min, max]);
  const parents = categories.filter((c) => c.parent_id === null);
  const data = list.data;

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{q ? `Results for “${q}”` : (activeCategory?.name ?? "All products")}</h1>
          {data && <p className="text-sm text-muted-foreground">{data.total} {data.total === 1 ? "product" : "products"}</p>}
        </div>
        <Select aria-label="Sort by" value={sort} onChange={(e) => update({ sort: e.target.value === "newest" ? null : e.target.value })}>
          <option value="newest">Newest</option>
          <option value="popular">Most popular</option>
          <option value="price_asc">Price: low to high</option>
          <option value="price_desc">Price: high to low</option>
          <option value="name">Name</option>
        </Select>
      </div>

      <div className="grid gap-8 lg:grid-cols-[14rem_1fr]">
        <aside className="space-y-6">
          <div>
            <h2 className="mb-2 text-sm font-medium">Categories</h2>
            <ul className="space-y-1 text-sm">
              <li><button type="button" onClick={() => update({ category: null })} className={!category ? "font-semibold" : "text-muted-foreground hover:text-foreground"}>All</button></li>
              {parents.map((p) => (
                <li key={p.id}>
                  <button type="button" onClick={() => update({ category: p.slug })} className={category === p.slug ? "font-semibold" : "text-muted-foreground hover:text-foreground"}>
                    {p.name}
                  </button>
                  <ul className="ml-3 mt-1 space-y-1">
                    {categories.filter((c) => c.parent_id === p.id).map((c) => (
                      <li key={c.id}>
                        <button type="button" onClick={() => update({ category: c.slug })} className={category === c.slug ? "font-semibold" : "text-muted-foreground hover:text-foreground"}>
                          {c.name}
                        </button>
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ul>
          </div>
          <form
            onSubmit={(e) => { e.preventDefault(); update({ min: range.min || null, max: range.max || null }); }}
            className="space-y-2"
          >
            <h2 className="text-sm font-medium">Price</h2>
            <div className="flex items-center gap-2">
              <Input inputMode="decimal" placeholder="Min" aria-label="Minimum price" value={range.min} onChange={(e) => setRange((r) => ({ ...r, min: e.target.value }))} />
              <span className="text-muted-foreground">–</span>
              <Input inputMode="decimal" placeholder="Max" aria-label="Maximum price" value={range.max} onChange={(e) => setRange((r) => ({ ...r, max: e.target.value }))} />
            </div>
            <button type="submit" className="h-9 w-full rounded-lg border border-border text-sm hover:bg-muted">Apply</button>
          </form>
          <Checkbox label="In stock only" checked={inStock} onChange={(e) => update({ in_stock: e.target.checked ? "1" : null })} />
          {filtersActive && <button type="button" onClick={clear} className="text-sm text-primary hover:underline">Clear all filters</button>}
        </aside>

        <section aria-live="polite">
          {list.isPending ? (
            <ProductGridSkeleton />
          ) : list.isError ? (
            <p role="alert" className="text-sm text-destructive">Couldn&apos;t load products. Please try again.</p>
          ) : list.data.items.length === 0 ? (
            <div className="rounded-card border border-dashed border-border p-10 text-center">
              <p className="font-medium">No products found</p>
              <p className="mt-1 text-sm text-muted-foreground">Try a different search or remove some filters.</p>
              {filtersActive && <button type="button" onClick={clear} className="mt-3 text-sm text-primary hover:underline">Clear all filters</button>}
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4">
              {list.data.items.map((p) => <ProductCard key={p.id} product={p} />)}
            </div>
          )}
          {data && <Pager page={page} pages={data.pages} onPage={(n) => update({ page: n > 1 ? String(n) : null }, true)} />}
        </section>
      </div>
    </div>
  );
}
