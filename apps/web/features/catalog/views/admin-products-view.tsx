"use client";

import Link from "next/link";
import { Plus } from "lucide-react";
import { ROUTES } from "@repo/config";
import { buttonClasses } from "@repo/ui/button";
import { Card } from "@repo/ui/card";
import { Input } from "@repo/ui/input";
import { Select } from "@repo/ui/select";
import { Skeleton } from "@repo/ui/skeleton";
import { formatPrice } from "../../../lib/money";
import { useAdminProducts, type StatusFilter } from "../controllers/use-admin-products";
import { Badge, Pager, ProductImage } from "./ui";

export function AdminProductsView() {
  const { list, categories, q, setQ, status, setStatus, categoryId, setCategoryId, page, setPage, del, search } = useAdminProducts();
  const data = list.data;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">Products</h1>
        <Link href={`${ROUTES.adminProducts}/new`} className={buttonClasses()}>
          <Plus className="size-4" /> Add product
        </Link>
      </div>

      <form onSubmit={(e) => { e.preventDefault(); search(); }} className="flex flex-col gap-2 sm:flex-row">
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name or SKU" aria-label="Search products" className="sm:max-w-xs" />
        <Select aria-label="Category" value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
          <option value="">All categories</option>
          {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </Select>
        <Select aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value as StatusFilter)}>
          <option value="">Any status</option>
          <option value="active">Active</option>
          <option value="inactive">Hidden</option>
          <option value="out_of_stock">Out of stock</option>
        </Select>
        <button type="submit" className="h-10 rounded-lg border border-border px-4 text-sm hover:bg-muted">Search</button>
      </form>

      <Card className="overflow-x-auto p-0">
        {list.isPending ? (
          <div className="space-y-2 p-4"><Skeleton className="h-12" /><Skeleton className="h-12" /><Skeleton className="h-12" /></div>
        ) : list.isError ? (
          <p role="alert" className="p-6 text-sm text-destructive">Couldn&apos;t load products. Try again.</p>
        ) : data && data.items.length === 0 ? (
          <p className="p-6 text-sm text-muted-foreground">No products match. {q || status || categoryId ? "Try different filters." : "Add your first product."}</p>
        ) : (
          <table className="w-full text-left text-sm">
            <thead className="border-b border-border text-muted-foreground">
              <tr>
                <th className="px-4 py-3 font-medium">Product</th><th className="px-4 py-3 font-medium">Category</th>
                <th className="px-4 py-3 font-medium">Price</th><th className="px-4 py-3 font-medium">Stock</th>
                <th className="px-4 py-3 font-medium">Status</th><th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody>
              {data?.items.map((p) => (
                <tr key={p.id} className="border-b border-border last:border-0">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      <ProductImage src={p.images[0]?.url} alt="" className="size-10 shrink-0 rounded-md" />
                      <div><div className="font-medium">{p.name}</div><div className="text-xs text-muted-foreground">{p.sku}</div></div>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">{p.category?.name ?? "—"}</td>
                  <td className="px-4 py-3">
                    {p.discount_price != null ? (<><span className="font-medium">{formatPrice(p.discount_price)}</span> <span className="text-xs text-muted-foreground line-through">{formatPrice(p.price)}</span></>) : formatPrice(p.price)}
                  </td>
                  <td className="px-4 py-3">{p.stock === 0 ? <Badge tone="warn">Out of stock</Badge> : p.stock}</td>
                  <td className="space-x-1 px-4 py-3">
                    <Badge tone={p.is_active ? "ok" : "muted"}>{p.is_active ? "Active" : "Hidden"}</Badge>
                    {p.is_featured && <Badge>Featured</Badge>}
                  </td>
                  <td className="space-x-3 whitespace-nowrap px-4 py-3 text-right">
                    <Link href={`${ROUTES.adminProducts}/${p.id}`} className="text-primary hover:underline">Edit</Link>
                    <button type="button" onClick={() => del(p)} className="text-destructive hover:underline">Delete</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
      {data && <Pager page={page} pages={data.pages} onPage={setPage} />}
    </div>
  );
}
