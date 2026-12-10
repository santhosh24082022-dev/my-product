"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { ApiError, useCatalogGetProduct } from "@repo/api-client";
import { ROUTES } from "@repo/config";
import { Skeleton } from "@repo/ui/skeleton";
import { discountPercent, effectivePrice, formatPrice } from "../../../lib/money";
import { ProductReviews } from "../../reviews/views/product-reviews";
import { AddToCart } from "../../shop/views/add-to-cart";
import { WishlistButton } from "../../shop/views/header-buttons";
import { ImageLightbox } from "./image-lightbox";
import { Badge, ProductImage } from "./ui";

export function ProductDetailView({ slug }: { slug: string }) {
  const { data: p, isPending, error } = useCatalogGetProduct(slug);
  const [selected, setSelected] = useState(0);
  const [zoom, setZoom] = useState(false);
  const router = useRouter();
  const goBack = () => (window.history.length > 1 ? router.back() : router.push(ROUTES.products));

  if (isPending) {
    return <div className="mx-auto grid max-w-7xl gap-8 px-4 py-8 sm:px-6 md:grid-cols-2"><Skeleton className="aspect-square" /><Skeleton className="h-64" /></div>;
  }
  if (error || !p) {
    const missing = error instanceof ApiError && error.status === 404;
    return (
      <div className="mx-auto max-w-xl px-4 py-24 text-center">
        <h1 className="text-xl font-semibold">{missing ? "Product not found" : "Something went wrong"}</h1>
        <p className="mt-2 text-sm text-muted-foreground">{missing ? "It may have been removed or is no longer available." : "Please try again in a moment."}</p>
        <Link href={ROUTES.products} className="mt-4 inline-block text-sm font-medium text-primary hover:underline">Browse all products</Link>
      </div>
    );
  }

  const off = discountPercent(p);
  const image = p.images[Math.min(selected, p.images.length - 1)];

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <button type="button" onClick={goBack} className="mb-3 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden /> Back
      </button>
      <nav className="mb-4 text-sm text-muted-foreground" aria-label="Breadcrumb">
        <Link href={ROUTES.products} className="hover:underline">Products</Link>
        {p.category && <> / <Link href={`${ROUTES.products}?category=${p.category.slug}`} className="hover:underline">{p.category.name}</Link></>}
      </nav>
      {zoom && p.images.length > 0 && (
        <ImageLightbox images={p.images} index={Math.min(selected, p.images.length - 1)} alt={p.name} onIndex={setSelected} onClose={() => setZoom(false)} />
      )}
      <div className="grid gap-8 md:grid-cols-2">
        <div className="space-y-3">
          {image ? (
            <button type="button" onClick={() => setZoom(true)} aria-label="View larger image" className="block w-full cursor-zoom-in">
              <ProductImage src={image.url} alt={p.name} className="aspect-square w-full rounded-card" />
            </button>
          ) : (
            <ProductImage alt={p.name} className="aspect-square w-full rounded-card" />
          )}
          {p.images.length > 1 && (
            <div className="flex gap-2 overflow-x-auto">
              {p.images.map((img, i) => (
                <button key={img.id} type="button" onClick={() => setSelected(i)} aria-label={`Show image ${i + 1}`} aria-current={i === selected}
                  className={`shrink-0 overflow-hidden rounded-lg border-2 ${i === selected ? "border-primary" : "border-transparent"}`}>
                  <ProductImage src={img.url} alt="" className="size-16" />
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="space-y-5">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{p.name}</h1>
            <p className="mt-1 text-sm text-muted-foreground">SKU {p.sku}</p>
          </div>
          <div className="flex items-baseline gap-3">
            <span className="text-3xl font-semibold">{formatPrice(effectivePrice(p))}</span>
            {p.discount_price != null && (<><span className="text-lg text-muted-foreground line-through">{formatPrice(p.price)}</span><Badge tone="ok">{off}% off</Badge></>)}
          </div>
          <div>{p.stock === 0 ? <Badge tone="warn">Out of stock</Badge> : p.stock <= 5 ? <Badge tone="warn">Only {p.stock} left</Badge> : <Badge tone="ok">In stock</Badge>}</div>
          {p.description && <p className="whitespace-pre-line text-sm leading-relaxed text-muted-foreground">{p.description}</p>}
          <div className="flex flex-wrap items-center gap-3">
            <AddToCart productId={p.id} stock={p.stock} />
            <WishlistButton productId={p.id} className="border border-border" />
          </div>
        </div>
      </div>
      <ProductReviews productId={p.id} slug={p.slug} />
    </div>
  );
}
