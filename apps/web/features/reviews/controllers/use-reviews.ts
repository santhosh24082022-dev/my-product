"use client";

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  errorMessage,
  useAdminEngagementCreateCoupon,
  useAdminEngagementDeleteCoupon,
  useAdminEngagementDeleteReview,
  useAdminEngagementListCoupons,
  useAdminEngagementListReviews,
  useAdminEngagementUpdateCoupon,
  useReviewsDeleteReview,
  useReviewsListReviews,
  useReviewsMyReview,
  useReviewsSaveReview,
  type CouponBase,
  type CouponCreate,
  type ReviewIn,
} from "@repo/api-client";
import { useAuth } from "../../auth/providers/auth-provider";

const REVIEW_KEYS = ["/api/v1/catalog/products", "/api/v1/products", "/api/v1/admin/reviews"];
const COUPON_KEYS = ["/api/v1/admin/coupons", "/api/v1/checkout"];
const refresh = (qc: ReturnType<typeof useQueryClient>, prefixes: string[]) =>
  qc.invalidateQueries({ predicate: (q) => typeof q.queryKey[0] === "string" && prefixes.some((p) => (q.queryKey[0] as string).startsWith(p)) });

/** Everything the product page needs: public reviews, plus "may I review?" for signed-in customers. */
export function useProductReviews(productId: number, slug: string) {
  const qc = useQueryClient();
  const { user, status } = useAuth();
  const [page, setPage] = useState(1);
  const list = useReviewsListReviews(slug, { page, page_size: 5 });
  const mine = useReviewsMyReview(productId, { query: { enabled: status === "authenticated" } });
  const save = useReviewsSaveReview();
  const del = useReviewsDeleteReview();
  const done = () => refresh(qc, REVIEW_KEYS);

  return {
    list, page, setPage, signedIn: !!user, authLoading: status === "loading",
    canReview: mine.data?.can_review ?? false, mine: mine.data?.review ?? null, mineLoading: status === "authenticated" && mine.isPending,
    saving: save.isPending, deleting: del.isPending,
    save: (data: ReviewIn, onDone: () => void) =>
      save.mutate({ productId, data }, { onSuccess: () => { toast.success("Thanks for your review"); onDone(); void done(); }, onError: (e) => toast.error(errorMessage(e)) }),
    remove: () => del.mutate({ productId }, { onSuccess: () => { toast.success("Review deleted"); void done(); }, onError: (e) => toast.error(errorMessage(e)) }),
  };
}

export function useAdminReviews() {
  const qc = useQueryClient();
  const [rating, setRating] = useState("");
  const [page, setPage] = useState(1);
  const list = useAdminEngagementListReviews({ rating: rating ? Number(rating) : undefined, page });
  const del = useAdminEngagementDeleteReview();
  return {
    list, rating, page, setPage, deleting: del.isPending,
    setRating: (r: string) => { setRating(r); setPage(1); },
    remove: (reviewId: number) => del.mutate({ reviewId }, { onSuccess: () => { toast.success("Review removed"); void refresh(qc, REVIEW_KEYS); }, onError: (e) => toast.error(errorMessage(e)) }),
  };
}

export function useAdminCoupons() {
  const qc = useQueryClient();
  const list = useAdminEngagementListCoupons();
  const create = useAdminEngagementCreateCoupon();
  const update = useAdminEngagementUpdateCoupon();
  const del = useAdminEngagementDeleteCoupon();
  const fail = (e: unknown) => toast.error(errorMessage(e));
  const ok = (msg: string, after?: () => void) => () => { toast.success(msg); after?.(); void refresh(qc, COUPON_KEYS); };
  return {
    list, saving: create.isPending || update.isPending, busy: del.isPending,
    create: (data: CouponCreate, after: () => void) => create.mutate({ data }, { onSuccess: ok("Coupon created", after), onError: fail }),
    update: (couponId: number, data: CouponBase, after?: () => void) => update.mutate({ couponId, data }, { onSuccess: ok("Coupon updated", after), onError: fail }),
    remove: (couponId: number) => del.mutate({ couponId }, { onSuccess: ok("Coupon deleted"), onError: fail }),
  };
}
