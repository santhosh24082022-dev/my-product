"use client";

import { useState } from "react";
import { toast } from "sonner";
import { errorMessage, useOrdersQuote, type QuoteOut } from "@repo/api-client";

const KEY = "applied_coupon";

/** The coupon is remembered for the browser tab so a code applied in the cart is still applied at checkout. */
export const storedCoupon = {
  get(): string | null {
    try { return window.sessionStorage.getItem(KEY); } catch { return null; }
  },
  set(code: string | null) {
    try { code ? window.sessionStorage.setItem(KEY, code) : window.sessionStorage.removeItem(KEY); } catch { /* storage blocked: the coupon simply isn't remembered */ }
  },
};

/** Coupon box shared by the cart and checkout. The server decides validity; this only holds the code and its quote. */
export function useCoupon() {
  const quoteMutation = useOrdersQuote();
  const [input, setInput] = useState("");
  const [coupon, setCouponState] = useState<string | null>(() => (typeof window === "undefined" ? null : storedCoupon.get()));
  const [error, setError] = useState<string | null>(null);
  const [quote, setQuote] = useState<QuoteOut | null>(null);

  const setCoupon = (code: string | null) => { setCouponState(code); storedCoupon.set(code); };

  const apply = (override?: string) => {
    const code = (override ?? input).trim();
    if (!code) return;
    quoteMutation.mutate(
      { data: { coupon_code: code } },
      {
        onSuccess: (q) => { setCoupon(q.coupon_code ?? null); setQuote(q); setError(null); setInput(""); toast.success("Coupon applied"); },
        onError: (e) => setError(errorMessage(e)),
      },
    );
  };
  const remove = () => { setCoupon(null); setInput(""); setError(null); setQuote(null); };

  return { input, setInput, coupon, setCoupon, error, setError, quote, setQuote, apply, remove, applying: quoteMutation.isPending, quoteMutation };
}
