import Link from "next/link";
import type { ProductOut } from "@repo/api-client";
import { ROUTES } from "@repo/config";
import { WishlistButton } from "../../shop/views/header-buttons";
import { discountPercent, effectivePrice, formatPrice } from "../../../lib/money";
import { Badge, ProductImage } from "./ui";

export function ProductCard({ product: p }: { product: ProductOut }) {
  const off = discountPercent(p);
  return (
    <div className="group relative overflow-hidden rounded-card border border-border bg-card transition hover:shadow-md">
    <Link href={`${ROUTES.products}/${p.slug}`} className="block">
      <div className="relative aspect-square overflow-hidden bg-muted">
        <ProductImage src={p.images[0]?.url} alt={p.name} className="size-full transition duration-300 group-hover:scale-105" />
        {off > 0 && <span className="absolute left-2 top-2 rounded-full bg-primary px-2 py-0.5 text-xs font-medium text-primary-foreground">{off}% off</span>}
        {p.stock === 0 && <span className="absolute inset-x-0 bottom-0 bg-background/90 py-1 text-center text-xs font-medium">Out of stock</span>}
      </div>
      <div className="space-y-1 p-3">
        {p.category && <div className="text-xs text-muted-foreground">{p.category.name}</div>}
        <h3 className="line-clamp-2 text-sm font-medium">{p.name}</h3>
        <div className="flex items-baseline gap-2">
          <span className="font-semibold">{formatPrice(effectivePrice(p))}</span>
          {p.discount_price != null && <span className="text-xs text-muted-foreground line-through">{formatPrice(p.price)}</span>}
        </div>
        {p.stock > 0 && p.stock <= 5 && <Badge tone="warn">Only {p.stock} left</Badge>}
      </div>
    </Link>
    <WishlistButton productId={p.id} className="absolute right-2 top-2" />
    </div>
  );
}

export function ProductGridSkeleton({ count = 8 }: { count?: number }) {
  return (
    <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4" aria-hidden>
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="overflow-hidden rounded-card border border-border">
          <div className="aspect-square animate-pulse bg-muted" />
          <div className="space-y-2 p-3"><div className="h-4 w-3/4 animate-pulse rounded bg-muted" /><div className="h-4 w-1/3 animate-pulse rounded bg-muted" /></div>
        </div>
      ))}
    </div>
  );
}
