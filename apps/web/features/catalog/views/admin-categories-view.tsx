"use client";

import { Button } from "@repo/ui/button";
import { Card } from "@repo/ui/card";
import { Field } from "@repo/ui/field";
import { Input } from "@repo/ui/input";
import { Select } from "@repo/ui/select";
import { Skeleton } from "@repo/ui/skeleton";
import { useAdminCategories } from "../controllers/use-admin-categories";
import { Badge, Checkbox } from "./ui";

export function AdminCategoriesView() {
  const { list, categories, parents, form, editing, startEdit, submit, del, saving, nameOf } = useAdminCategories();
  const { register, formState } = form;

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight">Categories</h1>
      <div className="grid gap-6 lg:grid-cols-[22rem_1fr]">
        <Card>
          <form onSubmit={submit} noValidate className="space-y-4">
            <h2 className="font-medium">{editing ? `Edit “${editing.name}”` : "New category"}</h2>
            <Field label="Name" htmlFor="cat-name" error={formState.errors.name?.message}>
              <Input id="cat-name" invalid={!!formState.errors.name} {...register("name")} />
            </Field>
            <Field label="Parent category" htmlFor="cat-parent" hint="Optional. Categories nest one level deep.">
              <Select id="cat-parent" className="w-full" {...register("parent_id")}>
                <option value="">None (top level)</option>
                {parents.filter((p) => p.id !== editing?.id).map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </Select>
            </Field>
            <Checkbox label="Visible in the store" {...register("is_active")} />
            <div className="flex gap-2">
              <Button type="submit" loading={saving}>{editing ? "Save changes" : "Add category"}</Button>
              {editing && <Button type="button" variant="ghost" onClick={() => startEdit(null)}>Cancel</Button>}
            </div>
          </form>
        </Card>

        <Card className="overflow-x-auto p-0">
          {list.isPending ? (
            <div className="space-y-2 p-4"><Skeleton className="h-8" /><Skeleton className="h-8" /></div>
          ) : list.isError ? (
            <p role="alert" className="p-6 text-sm text-destructive">Couldn&apos;t load categories. Try again.</p>
          ) : categories.length === 0 ? (
            <p className="p-6 text-sm text-muted-foreground">No categories yet. Add your first one.</p>
          ) : (
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border text-muted-foreground">
                <tr><th className="px-4 py-3 font-medium">Name</th><th className="px-4 py-3 font-medium">Parent</th><th className="px-4 py-3 font-medium">Products</th><th className="px-4 py-3 font-medium">Status</th><th className="px-4 py-3" /></tr>
              </thead>
              <tbody>
                {categories.map((c) => (
                  <tr key={c.id} className="border-b border-border last:border-0">
                    <td className="px-4 py-3 font-medium">{c.name}<div className="text-xs font-normal text-muted-foreground">/{c.slug}</div></td>
                    <td className="px-4 py-3 text-muted-foreground">{nameOf(c.parent_id) ?? "—"}</td>
                    <td className="px-4 py-3">{c.product_count}</td>
                    <td className="px-4 py-3"><Badge tone={c.is_active ? "ok" : "muted"}>{c.is_active ? "Active" : "Hidden"}</Badge></td>
                    <td className="space-x-3 px-4 py-3 text-right">
                      <button type="button" onClick={() => startEdit(c)} className="text-primary hover:underline">Edit</button>
                      <button type="button" onClick={() => del(c)} className="text-destructive hover:underline">Delete</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
      </div>
    </div>
  );
}
