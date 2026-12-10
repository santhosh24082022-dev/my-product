"use client";

import Link from "next/link";
import { Card } from "@repo/ui/card";
import { Select } from "@repo/ui/select";
import { Skeleton } from "@repo/ui/skeleton";
import { Pager } from "../../catalog/views/ui";
import { useAdminReviews } from "../controllers/use-reviews";
import { Stars } from "./stars";

export function AdminReviewsView() {
  const { list, rating, setRating, page, setPage, remove, deleting } = useAdminReviews();
  const data = list.data;
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight">Reviews</h1>
      <Select aria-label="Rating" value={rating} onChange={(e) => setRating(e.target.value)}>
        <option value="">All ratings</option>
        {[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n} star{n > 1 ? "s" : ""}</option>)}
      </Select>
      <Card className="p-0">
        {list.isPending ? <div className="space-y-2 p-4"><Skeleton className="h-16" /><Skeleton className="h-16" /></div>
          : list.isError ? <p role="alert" className="p-6 text-sm text-destructive">Couldn&apos;t load reviews. Try again.</p>
          : data && data.items.length === 0 ? <p className="p-6 text-sm text-muted-foreground">No reviews{rating ? " with that rating" : " yet"}.</p>
          : (
            <ul className="divide-y divide-border">
              {data?.items.map((r) => (
                <li key={r.id} className="flex items-start justify-between gap-4 p-4">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2"><Stars value={r.rating} /><Link href={`/admin/products/${r.product_id}`} className="text-sm font-medium text-primary hover:underline">{r.product_name}</Link></div>
                    {r.title && <div className="font-medium">{r.title}</div>}
                    {r.comment && <p className="whitespace-pre-line text-sm">{r.comment}</p>}
                    <div className="text-xs text-muted-foreground">{r.author} · {new Date(r.created_at).toLocaleDateString(undefined, { dateStyle: "medium" })}</div>
                  </div>
                  <button type="button" disabled={deleting} className="shrink-0 text-sm text-destructive hover:underline" onClick={() => { if (window.confirm("Remove this review? This can't be undone.")) remove(r.id); }}>Remove</button>
                </li>
              ))}
            </ul>
          )}
      </Card>
      {data && <Pager page={page} pages={data.pages} onPage={setPage} />}
    </div>
  );
}
