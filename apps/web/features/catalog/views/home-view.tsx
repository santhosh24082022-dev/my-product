"use client";

import Link from "next/link";
import { useCatalogListCategories, useCatalogListProducts } from "@repo/api-client";
import { ROUTES, SITE } from "@repo/config";
import { buttonClasses } from "@repo/ui/button";
import { ProductCard, ProductGridSkeleton } from "./product-card";

export function HomeView() {
  const featured = useCatalogListProducts({ featured: true, page_size: 8 });
  const latest = useCatalogListProducts({ sort: "newest", page_size: 8 });
  const categories = useCatalogListCategories();
  const tops = (categories.data ?? []).filter((c) => c.parent_id === null && c.product_count >= 0);
  const shown = featured.data && featured.data.items.length > 0 ? featured : latest;

  return (
    <div>
      <section className="border-b border-border bg-muted/40">
        <div className="mx-auto max-w-7xl px-4 py-16 text-center sm:px-6 sm:py-24">
          <h1 className="text-4xl font-semibold tracking-tight sm:text-5xl">{SITE.name}</h1>
          <p className="mt-4 text-lg text-muted-foreground">{SITE.tagline}</p>
          <Link href={ROUTES.products} className={buttonClasses("primary", "lg", "mt-8")}>Shop all products</Link>
        </div>
      </section>

      {tops.length > 0 && (
        <section className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
          <h2 className="mb-4 text-xl font-semibold">Shop by category</h2>
          <div className="flex flex-wrap gap-2">
            {tops.map((c) => (
              <Link key={c.id} href={`${ROUTES.products}?category=${c.slug}`} className="rounded-full border border-border px-4 py-2 text-sm hover:bg-muted">{c.name}</Link>
            ))}
          </div>
        </section>
      )}

      <section className="mx-auto max-w-7xl px-4 pb-16 sm:px-6">
        <div className="mb-4 flex items-baseline justify-between">
          <h2 className="text-xl font-semibold">{shown === featured ? "Featured" : "New arrivals"}</h2>
          <Link href={ROUTES.products} className="text-sm text-primary hover:underline">View all</Link>
        </div>
        {shown.isPending ? (
          <ProductGridSkeleton />
        ) : shown.isError ? (
          <p role="alert" className="text-sm text-destructive">Couldn&apos;t load products.</p>
        ) : shown.data.items.length === 0 ? (
          <p className="rounded-card border border-dashed border-border p-10 text-center text-sm text-muted-foreground">No products yet. Check back soon.</p>
        ) : (
          <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4">
            {shown.data.items.map((p) => <ProductCard key={p.id} product={p} />)}
          </div>
        )}
      </section>
    </div>
  );
}
