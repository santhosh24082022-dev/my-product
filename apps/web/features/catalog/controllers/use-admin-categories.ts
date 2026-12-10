"use client";

import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import {
  errorMessage,
  useAdminCatalogCreateCategory,
  useAdminCatalogDeleteCategory,
  useAdminCatalogListCategories,
  useAdminCatalogUpdateCategory,
  type CategoryOut,
} from "@repo/api-client";
import { invalidateCatalog } from "../invalidate";
import { categorySchema, type CategoryFormValues } from "../schemas";

const EMPTY: CategoryFormValues = { name: "", parent_id: "", is_active: true };

export function useAdminCategories() {
  const qc = useQueryClient();
  const list = useAdminCatalogListCategories();
  const create = useAdminCatalogCreateCategory();
  const update = useAdminCatalogUpdateCategory();
  const remove = useAdminCatalogDeleteCategory();
  const [editing, setEditing] = useState<CategoryOut | null>(null);
  const form = useForm<CategoryFormValues>({ resolver: zodResolver(categorySchema), defaultValues: EMPTY });

  const categories = list.data ?? [];
  const parents = categories.filter((c) => c.parent_id === null);

  function startEdit(c: CategoryOut | null) {
    setEditing(c);
    form.reset(c ? { name: c.name, parent_id: c.parent_id ? String(c.parent_id) : "", is_active: c.is_active } : EMPTY);
  }

  const submit = form.handleSubmit((v) => {
    const data = { name: v.name.trim(), parent_id: v.parent_id ? Number(v.parent_id) : null, is_active: v.is_active };
    const done = (msg: string) => ({
      onSuccess: () => {
        toast.success(msg);
        void invalidateCatalog(qc);
        startEdit(null);
      },
      onError: (e: unknown) => toast.error(errorMessage(e)),
    });
    if (editing) update.mutate({ categoryId: editing.id, data }, done("Category updated"));
    else create.mutate({ data }, done("Category created"));
  });

  function del(c: CategoryOut) {
    if (!window.confirm(`Delete "${c.name}"? This can't be undone.`)) return;
    remove.mutate(
      { categoryId: c.id },
      {
        onSuccess: () => {
          toast.success("Category deleted");
          void invalidateCatalog(qc);
          if (editing?.id === c.id) startEdit(null);
        },
        onError: (e) => toast.error(errorMessage(e)),
      },
    );
  }

  return {
    list, categories, parents, form, editing, startEdit, submit, del,
    saving: create.isPending || update.isPending,
    nameOf: (id: number | null) => categories.find((c) => c.id === id)?.name ?? null,
  };
}
