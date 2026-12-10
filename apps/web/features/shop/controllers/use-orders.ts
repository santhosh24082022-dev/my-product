"use client";

import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { errorMessage, useOrdersCancel, useOrdersGetOrder, useOrdersListOrders, useOrdersSyncPayment } from "@repo/api-client";
import { useAuth } from "../../auth/providers/auth-provider";
import { invalidateShop, invalidateStock } from "../invalidate";

export function useOrderList() {
  const { status } = useAuth();
  const [page, setPage] = useState(1);
  const q = useOrdersListOrders({ page, page_size: 10 }, { query: { enabled: status === "authenticated" } });
  return { data: q.data, isPending: q.isPending, error: q.error, page, setPage };
}

export function useOrderDetail(orderId: number) {
  const qc = useQueryClient();
  const params = useSearchParams();
  const returnedFromStripe = params.get("paid") === "1";
  const order = useOrdersGetOrder(orderId);
  const cancel = useOrdersCancel();
  const sync = useOrdersSyncPayment();
  const synced = useRef(false);

  // Back from Stripe: confirm with Stripe directly in case the webhook hasn't arrived yet (always in local dev).
  const { mutate: syncPayment } = sync;
  useEffect(() => {
    if (!returnedFromStripe || synced.current) return;
    synced.current = true;
    syncPayment({ orderId }, { onSuccess: () => invalidateShop(qc, ["/api/v1/orders"]) });
  }, [returnedFromStripe, orderId, syncPayment, qc]);

  return {
    order: order.data,
    isPending: order.isPending,
    error: order.error,
    placed: params.get("placed") === "1",
    confirmingPayment: returnedFromStripe && sync.isPending,
    cancelling: cancel.isPending,
    cancel: () =>
      cancel.mutate(
        { orderId },
        {
          onSuccess: () => { toast.success("Order cancelled"); invalidateShop(qc, ["/api/v1/orders"]); invalidateStock(qc); },
          onError: (e) => toast.error(errorMessage(e)),
        },
      ),
  };
}
