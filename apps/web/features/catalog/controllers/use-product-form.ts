"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import {
  ApiError,
  errorMessage,
  useAdminCatalogCreateProduct,
  useAdminCatalogDeleteImage,
  useAdminCatalogGetProduct,
  useAdminCatalogListCategories,
  useAdminCatalogUpdateProduct,
  useAdminCatalogUploadImage,
  type ProductIn,
} from "@repo/api-client";
import { ROUTES } from "@repo/config";
import { fromMinor, toMinor } from "../../../lib/money";
import { invalidateCatalog } from "../invalidate";
import { productSchema, type ProductFormValues } from "../schemas";

const EMPTY: ProductFormValues = {
  name: "", sku: "", description: "", price: "", discount_price: "", stock: "0", category_id: "", is_active: true, is_featured: false,
};

/** Create (no id) or edit (id) a product, including its images. */
export function useProductForm(productId?: number) {
  const router = useRouter();
  const qc = useQueryClient();
  const product = useAdminCatalogGetProduct(productId ?? 0, { query: { enabled: productId !== undefined } });
  const categories = useAdminCatalogListCategories();
  const create = useAdminCatalogCreateProduct();
  const update = useAdminCatalogUpdateProduct();
  const upload = useAdminCatalogUploadImage();
  const removeImage = useAdminCatalogDeleteImage();
  const form = useForm<ProductFormValues>({ resolver: zodResolver(productSchema), defaultValues: EMPTY });
  const loaded = useRef<number | null>(null);

  useEffect(() => {
    const p = product.data;
    if (!p || loaded.current === p.id) return; // fill the form once, so a background refetch never wipes edits
    loaded.current = p.id;
    form.reset({
      name: p.name, sku: p.sku, description: p.description ?? "", price: fromMinor(p.price),
      discount_price: p.discount_price != null ? fromMinor(p.discount_price) : "", stock: String(p.stock),
      category_id: p.category ? String(p.category.id) : "", is_active: p.is_active, is_featured: p.is_featured,
    });
  }, [product.data, form]);

  const submit = form.handleSubmit((v) => {
    const data: ProductIn = {
      name: v.name.trim(), sku: v.sku.trim() || null, description: v.description.trim() || null,
      price: toMinor(v.price) ?? 0, discount_price: v.discount_price ? toMinor(v.discount_price) : null,
      stock: Number(v.stock), category_id: v.category_id ? Number(v.category_id) : null,
      is_active: v.is_active, is_featured: v.is_featured,
    };
    const onError = (e: unknown) => {
      if (e instanceof ApiError && e.status === 409) form.setError("sku", { message: e.message });
      else toast.error(errorMessage(e));
    };
    if (productId === undefined) {
      create.mutate({ data }, {
        onSuccess: (p) => {
          toast.success("Product created. Add images below.");
          void invalidateCatalog(qc);
          router.replace(`${ROUTES.adminProducts}/${p.id}`);
        },
        onError,
      });
    } else {
      update.mutate({ productId, data }, {
        onSuccess: () => { toast.success("Product saved"); void invalidateCatalog(qc); },
        onError,
      });
    }
  });

  async function addImages(files: FileList | null) {
    if (!files || productId === undefined) return;
    // mutateAsync per file: mutate()'s per-call callbacks only fire for the most recent call.
    for (const file of Array.from(files)) {
      try {
        await upload.mutateAsync({ productId, data: { file } });
      } catch (e) {
        toast.error(`${file.name}: ${errorMessage(e)}`);
      }
    }
    await invalidateCatalog(qc);
  }

  function deleteImage(imageId: number) {
    if (productId === undefined) return;
    removeImage.mutate({ productId, imageId }, {
      onSuccess: () => void invalidateCatalog(qc),
      onError: (e) => toast.error(errorMessage(e)),
    });
  }

  return {
    form, submit, product, categories: categories.data ?? [], addImages, deleteImage,
    saving: create.isPending || update.isPending, uploading: upload.isPending, isEdit: productId !== undefined,
  };
}
