"use client";

import { useEffect, useMemo, useRef, useState } from "react";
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
  useAdminCatalogDeleteProduct,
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

const ACCEPTED = ["image/jpeg", "image/png", "image/webp"];
const MAX_BYTES = 5 * 1024 * 1024;
const MAX_IMAGES = 8; // keep in step with MAX_IMAGES on the API

const EMPTY: ProductFormValues = {
  name: "", sku: "", description: "", price: "", discount_price: "", stock: "0", category_id: "", is_active: true, is_featured: false,
};

/** Create (no id) or edit (id) a product, including its images. */
export function useProductForm(productId?: string) {
  const router = useRouter();
  const qc = useQueryClient();
  const product = useAdminCatalogGetProduct(productId ?? "", { query: { enabled: productId !== undefined } });
  const categories = useAdminCatalogListCategories();
  const create = useAdminCatalogCreateProduct();
  const update = useAdminCatalogUpdateProduct();
  const upload = useAdminCatalogUploadImage();
  const removeImage = useAdminCatalogDeleteImage();
  const removeProduct = useAdminCatalogDeleteProduct();
  const form = useForm<ProductFormValues>({ resolver: zodResolver(productSchema), defaultValues: EMPTY });
  const loaded = useRef<string | null>(null);

  // A new product must come with at least one image: chosen here, uploaded right after the product is created.
  const [pending, setPending] = useState<File[]>([]);
  const [imageError, setImageError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const previews = useMemo(() => pending.map((f) => URL.createObjectURL(f)), [pending]);
  useEffect(() => () => previews.forEach((u) => URL.revokeObjectURL(u)), [previews]);

  function pickImages(files: FileList | null) {
    if (!files) return;
    const next = [...pending];
    let problem: string | null = null;
    for (const f of Array.from(files)) {
      if (!ACCEPTED.includes(f.type)) problem = `${f.name}: use a JPEG, PNG or WebP image`;
      else if (f.size > MAX_BYTES) problem = `${f.name}: larger than 5 MB`;
      else if (next.length >= MAX_IMAGES) problem = `At most ${MAX_IMAGES} images`;
      else next.push(f);
    }
    setPending(next);
    setImageError(problem ?? (next.length ? null : imageError));
  }
  const dropPending = (i: number) => setPending((cur) => cur.filter((_, k) => k !== i));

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

  const save = form.handleSubmit((v) => {
    if (productId === undefined && pending.length === 0) return; // an image is required to create a product
    const data: ProductIn = {
      name: v.name.trim(), sku: v.sku.trim() || null, description: v.description.trim() || null,
      price: toMinor(v.price) ?? 0, discount_price: v.discount_price ? toMinor(v.discount_price) : null,
      stock: Number(v.stock), category_id: v.category_id || null,
      is_active: v.is_active, is_featured: v.is_featured,
    };
    const onError = (e: unknown) => {
      if (e instanceof ApiError && e.status === 409) form.setError("sku", { message: e.message });
      else toast.error(errorMessage(e));
    };
    if (productId === undefined) {
      void createWithImages(data, onError);
    } else {
      update.mutate({ productId, data }, {
        onSuccess: () => { toast.success("Product saved"); void invalidateCatalog(qc); },
        onError,
      });
    }
  });

  async function createWithImages(data: ProductIn, onError: (e: unknown) => void) {
    setCreating(true);
    let created: { id: string } | null = null;
    try {
      created = await create.mutateAsync({ data });
    } catch (e) {
      onError(e);
      setCreating(false);
      return;
    }
    try {
      for (const file of pending) await upload.mutateAsync({ productId: created.id, data: { file } });
    } catch (e) {
      // Never leave a product behind without its image: undo the create and let the admin retry.
      await removeProduct.mutateAsync({ productId: created.id }).catch(() => undefined);
      setImageError(`Image upload failed: ${errorMessage(e)}. The product was not created, please try again.`);
      setCreating(false);
      void invalidateCatalog(qc);
      return;
    }
    toast.success("Product created");
    void invalidateCatalog(qc);
    router.replace(ROUTES.adminProducts);
  }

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

  /** Create mode needs an image before anything is sent; edit mode keeps whatever images already exist. */
  const submit = (e?: React.BaseSyntheticEvent) => {
    if (productId === undefined && pending.length === 0) setImageError("Add at least one product image");
    else setImageError(null);
    return save(e).then(() => undefined);
  };

  function deleteImage(imageId: string) {
    if (productId === undefined) return;
    removeImage.mutate({ productId, imageId }, {
      onSuccess: () => void invalidateCatalog(qc),
      onError: (e) => toast.error(errorMessage(e)),
    });
  }

  return {
    form, submit, product, categories: categories.data ?? [], addImages, deleteImage,
    saving: creating || update.isPending, pending, previews, pickImages, dropPending, imageError, uploading: upload.isPending, isEdit: productId !== undefined,
  };
}
