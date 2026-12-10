"use client";

import Link from "next/link";
import { ImagePlus, X } from "lucide-react";
import { ROUTES } from "@repo/config";
import { Button } from "@repo/ui/button";
import { Card } from "@repo/ui/card";
import { Field } from "@repo/ui/field";
import { Input } from "@repo/ui/input";
import { Select } from "@repo/ui/select";
import { Skeleton } from "@repo/ui/skeleton";
import { useProductForm } from "../controllers/use-product-form";
import { Checkbox, ProductImage } from "./ui";

export function ProductFormView({ productId }: { productId?: string }) {
  const { form, submit, product, categories, addImages, deleteImage, saving, uploading, isEdit, pending, previews, pickImages, dropPending, imageError } = useProductForm(productId);
  const { register, formState: { errors } } = form;

  if (isEdit && product.isPending) return <Skeleton className="h-96 max-w-3xl" />;
  if (isEdit && product.isError) {
    return <p role="alert" className="text-sm text-destructive">Product not found. <Link href={ROUTES.adminProducts} className="underline">Back to products</Link></p>;
  }

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <Link href={ROUTES.adminProducts} className="text-sm text-muted-foreground hover:underline">← Products</Link>
        <h1 className="text-2xl font-semibold tracking-tight">{isEdit ? "Edit product" : "New product"}</h1>
      </div>

      <Card>
        <form onSubmit={submit} noValidate className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <Field label="Name" htmlFor="p-name" error={errors.name?.message}>
                <Input id="p-name" invalid={!!errors.name} {...register("name")} />
              </Field>
            </div>
            <Field label="SKU (optional)" htmlFor="p-sku" error={errors.sku?.message} hint="Product code. Leave blank to generate one">
              <Input id="p-sku" invalid={!!errors.sku} {...register("sku")} />
            </Field>
            <Field label="Category" htmlFor="p-cat">
              <Select id="p-cat" className="w-full" {...register("category_id")}>
                <option value="">Uncategorised</option>
                {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </Select>
            </Field>
            <Field label="Price" htmlFor="p-price" error={errors.price?.message}>
              <Input id="p-price" inputMode="decimal" placeholder="0.00" invalid={!!errors.price} {...register("price")} />
            </Field>
            <Field label="Sale price" htmlFor="p-sale" error={errors.discount_price?.message} hint="Optional. Must be lower than the price.">
              <Input id="p-sale" inputMode="decimal" placeholder="0.00" invalid={!!errors.discount_price} {...register("discount_price")} />
            </Field>
            <Field label="Stock" htmlFor="p-stock" error={errors.stock?.message}>
              <Input id="p-stock" inputMode="numeric" invalid={!!errors.stock} {...register("stock")} />
            </Field>
          </div>
          <Field label="Description" htmlFor="p-desc">
            <textarea id="p-desc" rows={5} className="w-full rounded-lg border border-border bg-card px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" {...register("description")} />
          </Field>
          {!isEdit && (
            <fieldset className="space-y-2" aria-describedby="p-img-help">
              <legend className="text-sm font-medium">Product images <span className="text-destructive" aria-hidden>*</span></legend>
              <p id="p-img-help" className="text-sm text-muted-foreground">Required. JPEG, PNG or WebP, up to 5 MB each, max 8. The first image is the cover.</p>
              <div className="flex flex-wrap gap-3">
                {previews.map((src, i) => (
                  <div key={src} className="relative">
                    <ProductImage src={src} alt={pending[i]?.name ?? `Image ${i + 1}`} className="size-24 rounded-lg" />
                    {i === 0 && <span className="absolute bottom-1 left-1 rounded bg-background/90 px-1.5 text-[10px] font-medium">Cover</span>}
                    <button type="button" onClick={() => dropPending(i)} disabled={saving} aria-label={`Remove image ${i + 1}`}
                      className="absolute -right-2 -top-2 grid size-6 place-items-center rounded-full bg-destructive text-white shadow">
                      <X className="size-3.5" />
                    </button>
                  </div>
                ))}
                <label className={`grid size-24 cursor-pointer place-items-center rounded-lg border border-dashed text-muted-foreground hover:bg-muted ${imageError ? "border-destructive" : "border-border"}`}>
                  <span className="flex flex-col items-center gap-1 text-xs"><ImagePlus className="size-5" />Add</span>
                  <input type="file" accept="image/jpeg,image/png,image/webp" multiple className="sr-only" disabled={saving}
                    onChange={(e) => { pickImages(e.target.files); e.target.value = ""; }} />
                </label>
              </div>
              {imageError && <p role="alert" className="text-sm text-destructive">{imageError}</p>}
            </fieldset>
          )}
          <div className="flex flex-wrap gap-6">
            <Checkbox label="Visible in the store" {...register("is_active")} />
            <Checkbox label="Featured on the home page" {...register("is_featured")} />
          </div>
          <Button type="submit" loading={saving}>{isEdit ? "Save changes" : "Create product"}</Button>
        </form>
      </Card>

      {isEdit && (
        <Card className="space-y-4">
          <div>
            <h2 className="font-medium">Images</h2>
            <p className="text-sm text-muted-foreground">JPEG, PNG or WebP, up to 5 MB each, max 8. The first image is the cover.</p>
          </div>
          <div className="flex flex-wrap gap-3">
            {product.data?.images.map((img, i) => (
              <div key={img.id} className="group relative">
                <ProductImage src={img.url} alt={`Product image ${i + 1}`} className="size-24 rounded-lg" />
                {i === 0 && <span className="absolute bottom-1 left-1 rounded bg-background/90 px-1.5 text-[10px] font-medium">Cover</span>}
                <button type="button" onClick={() => deleteImage(img.id)} aria-label={`Remove image ${i + 1}`}
                  className="absolute -right-2 -top-2 grid size-6 place-items-center rounded-full bg-destructive text-white shadow">
                  <X className="size-3.5" />
                </button>
              </div>
            ))}
            <label className="grid size-24 cursor-pointer place-items-center rounded-lg border border-dashed border-border text-muted-foreground hover:bg-muted">
              <span className="flex flex-col items-center gap-1 text-xs"><ImagePlus className="size-5" />{uploading ? "Uploading…" : "Add"}</span>
              <input type="file" accept="image/jpeg,image/png,image/webp" multiple className="sr-only"
                onChange={(e) => { addImages(e.target.files); e.target.value = ""; }} />
            </label>
          </div>
        </Card>
      )}
    </div>
  );
}
