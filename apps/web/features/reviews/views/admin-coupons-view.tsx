"use client";

import { useState } from "react";
import type { CouponOut } from "@repo/api-client";
import { Button } from "@repo/ui/button";
import { Card } from "@repo/ui/card";
import { Field } from "@repo/ui/field";
import { Input } from "@repo/ui/input";
import { Select } from "@repo/ui/select";
import { Skeleton } from "@repo/ui/skeleton";
import { formatPrice, fromMinor, toMinor } from "../../../lib/money";
import { Badge } from "../../catalog/views/ui";
import { useAdminCoupons } from "../controllers/use-reviews";

interface Draft { code: string; type: "percent" | "fixed"; value: string; min: string; max: string; expires: string; active: boolean }
const EMPTY: Draft = { code: "", type: "percent", value: "", min: "", max: "", expires: "", active: true };
const toDraft = (c: CouponOut): Draft => ({
  code: c.code, type: c.discount_type, value: c.discount_type === "percent" ? String(c.value) : fromMinor(c.value),
  min: c.min_order ? fromMinor(c.min_order) : "", max: c.max_uses ? String(c.max_uses) : "", expires: c.expires_at ? c.expires_at.slice(0, 10) : "", active: c.is_active,
});

function describe(c: CouponOut) {
  const off = c.discount_type === "percent" ? `${c.value}% off` : `${formatPrice(c.value)} off`;
  return c.min_order ? `${off} over ${formatPrice(c.min_order)}` : off;
}

function CouponForm({ initial, editing, saving, onSubmit, onCancel }: { initial: Draft; editing: boolean; saving: boolean; onSubmit: (d: Draft) => string | null; onCancel?: () => void }) {
  const [d, setD] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD((p) => ({ ...p, [k]: v }));
  return (
    <form noValidate onSubmit={(e) => { e.preventDefault(); setError(onSubmit(d)); }} className="grid gap-4 sm:grid-cols-3">
      <Field label="Code" htmlFor="cp-code"><Input id="cp-code" value={d.code} disabled={editing} onChange={(e) => set("code", e.target.value.toUpperCase())} className="uppercase" placeholder="SUMMER10" /></Field>
      <Field label="Type" htmlFor="cp-type">
        <Select id="cp-type" className="w-full" value={d.type} onChange={(e) => set("type", e.target.value as Draft["type"])}><option value="percent">Percent off</option><option value="fixed">Fixed amount off</option></Select>
      </Field>
      <Field label={d.type === "percent" ? "Percent (1-100)" : "Amount (₹)"} htmlFor="cp-value"><Input id="cp-value" inputMode="decimal" value={d.value} onChange={(e) => set("value", e.target.value)} /></Field>
      <Field label="Minimum order (₹, optional)" htmlFor="cp-min"><Input id="cp-min" inputMode="decimal" value={d.min} onChange={(e) => set("min", e.target.value)} /></Field>
      <Field label="Max uses (optional)" htmlFor="cp-max"><Input id="cp-max" inputMode="numeric" value={d.max} onChange={(e) => set("max", e.target.value)} /></Field>
      <Field label="Expires on (optional)" htmlFor="cp-exp"><Input id="cp-exp" type="date" value={d.expires} onChange={(e) => set("expires", e.target.value)} /></Field>
      <label className="flex items-center gap-2 text-sm sm:col-span-3"><input type="checkbox" className="size-4 accent-[var(--primary)]" checked={d.active} onChange={(e) => set("active", e.target.checked)} /> Active (customers can use it)</label>
      {error && <p role="alert" className="text-sm text-destructive sm:col-span-3">{error}</p>}
      <div className="flex gap-2 sm:col-span-3"><Button type="submit" loading={saving}>{editing ? "Save changes" : "Create coupon"}</Button>{onCancel && <Button type="button" variant="outline" onClick={onCancel}>Cancel</Button>}</div>
    </form>
  );
}

export function AdminCouponsView() {
  const { list, saving, create, update, remove, busy } = useAdminCoupons();
  const [editing, setEditing] = useState<string | "new" | null>(null);

  /** Validates the draft and returns an error message, or null after sending it. */
  const submit = (d: Draft, id?: string): string | null => {
    const value = d.type === "percent" ? Number(d.value) : toMinor(d.value);
    if (!id && !/^[A-Za-z0-9_-]{3,40}$/.test(d.code)) return "Code must be 3-40 letters, numbers, - or _.";
    if (value === null || !Number.isFinite(value) || value <= 0) return "Enter a discount greater than zero.";
    if (d.type === "percent" && (value > 100 || !Number.isInteger(value))) return "Percent must be a whole number from 1 to 100.";
    const min = d.min.trim() ? toMinor(d.min) : 0;
    if (min === null) return "Minimum order isn't a valid amount.";
    const max = d.max.trim() ? Number(d.max) : null;
    if (max !== null && (!Number.isInteger(max) || max < 1)) return "Max uses must be a whole number of at least 1.";
    const expires_at = d.expires ? new Date(`${d.expires}T23:59:59`).toISOString() : null;
    const base = { discount_type: d.type, value, min_order: min, max_uses: max, expires_at, is_active: d.active };
    const done = () => setEditing(null);
    if (id) update(id, base, done);
    else create({ ...base, code: d.code }, done);
    return null;
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between"><h1 className="text-2xl font-semibold tracking-tight">Coupons</h1>{editing !== "new" && <Button onClick={() => setEditing("new")}>New coupon</Button>}</div>
      {editing === "new" && <Card><CouponForm initial={EMPTY} editing={false} saving={saving} onSubmit={(d) => submit(d)} onCancel={() => setEditing(null)} /></Card>}
      <Card className="p-0">
        {list.isPending ? <div className="space-y-2 p-4"><Skeleton className="h-12" /><Skeleton className="h-12" /></div>
          : list.isError ? <p role="alert" className="p-6 text-sm text-destructive">Couldn&apos;t load coupons. Try again.</p>
          : list.data.length === 0 ? <p className="p-6 text-sm text-muted-foreground">No coupons yet.</p>
          : (
            <ul className="divide-y divide-border">
              {list.data.map((c) => {
                const expired = !!c.expires_at && new Date(c.expires_at) < new Date();
                return (
                  <li key={c.id} className="p-4">
                    {editing === c.id ? (
                      <CouponForm initial={toDraft(c)} editing saving={saving} onSubmit={(d) => submit(d, c.id)} onCancel={() => setEditing(null)} />
                    ) : (
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-2"><span className="font-mono font-semibold">{c.code}</span><Badge tone={c.is_active && !expired ? "ok" : "muted"}>{expired ? "Expired" : c.is_active ? "Active" : "Inactive"}</Badge></div>
                          <div className="text-sm text-muted-foreground">{describe(c)} · used {c.used_count}{c.max_uses ? ` of ${c.max_uses}` : ""}{c.expires_at ? ` · expires ${new Date(c.expires_at).toLocaleDateString(undefined, { dateStyle: "medium" })}` : ""}</div>
                        </div>
                        <div className="flex gap-3 text-sm">
                          <button type="button" className="text-primary hover:underline" onClick={() => setEditing(c.id)}>Edit</button>
                          <button type="button" disabled={busy} className="text-destructive hover:underline" onClick={() => { if (window.confirm(`Delete ${c.code}?`)) remove(c.id); }}>Delete</button>
                        </div>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
      </Card>
    </div>
  );
}
