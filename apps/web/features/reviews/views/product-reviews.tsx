"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReviewOut } from "@repo/api-client";
import { ROUTES } from "@repo/config";
import { Button } from "@repo/ui/button";
import { Field } from "@repo/ui/field";
import { Input } from "@repo/ui/input";
import { Skeleton } from "@repo/ui/skeleton";
import { Pager } from "../../catalog/views/ui";
import { useProductReviews } from "../controllers/use-reviews";
import { StarPicker, Stars } from "./stars";

const area = "min-h-24 w-full rounded-lg border border-border bg-card px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

function ReviewForm({ initial, saving, onSave, onCancel }: { initial: ReviewOut | null; saving: boolean; onSave: (v: { rating: number; title: string; comment: string }) => void; onCancel?: () => void }) {
  const [rating, setRating] = useState(initial?.rating ?? 0);
  const [title, setTitle] = useState(initial?.title ?? "");
  const [comment, setComment] = useState(initial?.comment ?? "");
  const [touched, setTouched] = useState(false);
  return (
    <form
      noValidate
      onSubmit={(e) => { e.preventDefault(); setTouched(true); if (rating > 0) onSave({ rating, title, comment }); }}
      className="space-y-3 rounded-card border border-border bg-card p-4"
    >
      <div>
        <StarPicker value={rating} onChange={setRating} />
        {touched && rating === 0 && <p role="alert" className="mt-1 text-sm text-destructive">Choose a star rating.</p>}
      </div>
      <Field label="Title (optional)" htmlFor="rv-title"><Input id="rv-title" value={title} maxLength={150} onChange={(e) => setTitle(e.target.value)} /></Field>
      <Field label="Your review (optional)" htmlFor="rv-body"><textarea id="rv-body" className={area} maxLength={2000} value={comment} onChange={(e) => setComment(e.target.value)} /></Field>
      <div className="flex gap-2">
        <Button type="submit" loading={saving}>{initial ? "Update review" : "Submit review"}</Button>
        {onCancel && <Button type="button" variant="outline" onClick={onCancel}>Cancel</Button>}
      </div>
    </form>
  );
}

export function ProductReviews({ productId, slug }: { productId: number; slug: string }) {
  const r = useProductReviews(productId, slug);
  const pathname = usePathname();
  const [editing, setEditing] = useState(false);
  const data = r.list.data;

  return (
    <section aria-labelledby="reviews-heading" className="mt-12 space-y-6 border-t border-border pt-8">
      <h2 id="reviews-heading" className="text-xl font-semibold">Customer reviews</h2>

      {r.list.isPending ? <Skeleton className="h-24" /> : r.list.isError || !data ? (
        <p role="alert" className="text-sm text-destructive">Couldn&apos;t load reviews. Please refresh.</p>
      ) : (
        <div className="grid gap-8 md:grid-cols-[16rem_1fr]">
          <div className="space-y-3">
            {data.total === 0 ? <p className="text-sm text-muted-foreground">No reviews yet.</p> : (
              <>
                <div className="flex items-center gap-2"><span className="text-3xl font-semibold">{data.average.toFixed(1)}</span><Stars value={data.average} /></div>
                <p className="text-sm text-muted-foreground">{data.total} {data.total === 1 ? "review" : "reviews"}</p>
                <ul className="space-y-1.5" aria-label="Rating breakdown">
                  {[5, 4, 3, 2, 1].map((star) => {
                    const n = data.distribution[star - 1] ?? 0;
                    return (
                      <li key={star} className="flex items-center gap-2 text-xs">
                        <span className="w-8 text-muted-foreground">{star} star</span>
                        <span className="h-2 flex-1 overflow-hidden rounded-full bg-muted"><span className="block h-full bg-amber-400" style={{ width: `${(n / data.total) * 100}%` }} /></span>
                        <span className="w-6 text-right tabular-nums text-muted-foreground">{n}</span>
                      </li>
                    );
                  })}
                </ul>
              </>
            )}
          </div>

          <div className="space-y-5">
            {r.authLoading || r.mineLoading ? null : !r.signedIn ? (
              <p className="text-sm text-muted-foreground"><Link href={`${ROUTES.login}?next=${encodeURIComponent(pathname)}`} className="font-medium text-primary hover:underline">Sign in</Link> to review products you&apos;ve bought.</p>
            ) : r.mine && !editing ? (
              <div className="space-y-2 rounded-card border border-primary/30 bg-primary/5 p-4">
                <div className="text-sm font-medium">Your review</div>
                <Stars value={r.mine.rating} />
                {r.mine.title && <div className="font-medium">{r.mine.title}</div>}
                {r.mine.comment && <p className="text-sm">{r.mine.comment}</p>}
                <div className="flex gap-3 text-sm">
                  <button type="button" className="text-primary hover:underline" onClick={() => setEditing(true)}>Edit</button>
                  <button type="button" disabled={r.deleting} className="text-destructive hover:underline" onClick={() => { if (window.confirm("Delete your review?")) r.remove(); }}>Delete</button>
                </div>
              </div>
            ) : r.canReview || editing ? (
              <ReviewForm initial={r.mine} saving={r.saving} onSave={(v) => r.save({ rating: v.rating, title: v.title || null, comment: v.comment || null }, () => setEditing(false))} onCancel={editing ? () => setEditing(false) : undefined} />
            ) : (
              <p className="text-sm text-muted-foreground">You can review this product once your order with it has been delivered.</p>
            )}

            <ul className="space-y-5">
              {data.items.filter((x) => x.id !== r.mine?.id).map((x) => (
                <li key={x.id} className="space-y-1 border-b border-border pb-4 last:border-0">
                  <Stars value={x.rating} />
                  {x.title && <div className="font-medium">{x.title}</div>}
                  {x.comment && <p className="whitespace-pre-line text-sm">{x.comment}</p>}
                  <div className="text-xs text-muted-foreground">{x.author} · {new Date(x.created_at).toLocaleDateString(undefined, { dateStyle: "medium" })} · Verified purchase</div>
                </li>
              ))}
            </ul>
            <Pager page={r.page} pages={data.pages} onPage={r.setPage} />
          </div>
        </div>
      )}
    </section>
  );
}
