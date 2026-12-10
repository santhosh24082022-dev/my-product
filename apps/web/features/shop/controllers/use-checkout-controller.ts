"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  ApiError,
  errorMessage,
  useOrdersCheckoutConfig,
  useOrdersPlaceOrder,
  useOrdersQuote,
  type PlaceOrderInPaymentMethod,
  type QuoteOut,
} from "@repo/api-client";
import { ROUTES } from "@repo/config";
import { invalidateShop, invalidateStock } from "../invalidate";
import { useAddresses } from "./use-addresses";
import { useCart } from "./use-cart";

const newKey = () => (typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`);

export function useCheckoutController() {
  const router = useRouter();
  const qc = useQueryClient();
  const { cart, isPending: cartPending } = useCart();
  const addr = useAddresses();
  const config = useOrdersCheckoutConfig();
  // One key per checkout attempt: a double-click or retry can never create two orders.
  const [idempotencyKey, setIdempotencyKey] = useState(newKey);
  const place = useOrdersPlaceOrder({ request: { headers: { "Idempotency-Key": idempotencyKey } } });
  const quoteMutation = useOrdersQuote();

  const [addressId, setAddressId] = useState<number | null>(null);
  const [method, setMethod] = useState<PlaceOrderInPaymentMethod>("cod");
  const [couponInput, setCouponInput] = useState("");
  const [coupon, setCoupon] = useState<string | null>(null);
  const [couponError, setCouponError] = useState<string | null>(null);
  const [quote, setQuote] = useState<QuoteOut | null>(null);
  const redirecting = useRef(false);
  const [placedOrderId, setPlacedOrderId] = useState<number | null>(null); // set once the order exists, while we navigate to it

  // Default to the saved default address once addresses load.
  useEffect(() => {
    if (addressId === null && addr.addresses?.length) setAddressId((addr.addresses.find((a) => a.is_default) ?? addr.addresses[0]!).id);
  }, [addr.addresses, addressId]);

  // Keep totals in step with the cart (and any applied coupon).
  const subtotalKey = cart ? `${cart.subtotal}:${cart.item_count}` : "";
  const { mutate: requote } = quoteMutation;
  useEffect(() => {
    if (!cart || cart.items.length === 0) return;
    requote(
      { data: { coupon_code: coupon } },
      {
        onSuccess: (q) => { setQuote(q); setCouponError(null); },
        onError: (e) => {
          if (coupon) { setCoupon(null); setCouponError(errorMessage(e)); } // coupon stopped being valid (e.g. cart shrank)
        },
      },
    );
  }, [subtotalKey, coupon, requote]); // eslint-disable-line react-hooks/exhaustive-deps

  const applyCoupon = () => {
    const code = couponInput.trim();
    if (!code) return;
    quoteMutation.mutate(
      { data: { coupon_code: code } },
      {
        onSuccess: (q) => { setCoupon(q.coupon_code ?? null); setQuote(q); setCouponError(null); toast.success("Coupon applied"); },
        onError: (e) => setCouponError(errorMessage(e)),
      },
    );
  };
  const removeCoupon = () => { setCoupon(null); setCouponInput(""); setCouponError(null); };

  const stripeEnabled = config.data?.stripe_enabled ?? false;
  const method_ = method === "stripe" && !stripeEnabled ? "cod" : method;
  const canPlace = !!cart && cart.items.length > 0 && !cart.has_issues && addressId !== null && !!quote && !place.isPending && !redirecting.current;

  const placeOrder = () => {
    if (!canPlace || addressId === null) return;
    place.mutate(
      { data: { address_id: addressId, payment_method: method_, coupon_code: coupon } },
      {
        onSuccess: (res) => {
          redirecting.current = true;
          setPlacedOrderId(res.order.id);
          invalidateShop(qc);
          invalidateStock(qc);
          setIdempotencyKey(newKey());
          if (res.payment_url) window.location.assign(res.payment_url); // hosted Stripe page
          else router.replace(`${ROUTES.orders}/${res.order.id}?placed=1`);
        },
        onError: (e) => {
          toast.error(errorMessage(e));
          if (e instanceof ApiError && e.status === 409) invalidateShop(qc, ["/api/v1/cart"]); // stock changed: refresh the cart
        },
      },
    );
  };

  return {
    cart, cartPending, addresses: addr.addresses, addressesPending: addr.isPending, addr,
    addressId, setAddressId, method: method_, setMethod, stripeEnabled,
    couponInput, setCouponInput, coupon, couponError, applyCoupon, removeCoupon, applying: quoteMutation.isPending,
    quote, placing: place.isPending, canPlace, placeOrder, placedOrderId,
  };
}
