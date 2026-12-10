"use client";

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  errorMessage,
  useAdminOrdersGetOrder,
  useAdminOrdersListOrders,
  useAdminOrdersSetStatus,
  useAdminUsersListUsers,
  useAdminUsersSetActive,
  type AdminOrdersListOrdersStatus,
} from "@repo/api-client";

/** Orders, users and the overview all derive from orders: refresh every admin/order query after a change. */
const invalidateOps = (qc: ReturnType<typeof useQueryClient>) =>
  qc.invalidateQueries({
    predicate: (q) => {
      const k = q.queryKey[0];
      return typeof k === "string" && (k.startsWith("/api/v1/admin/orders") || k.startsWith("/api/v1/admin/users") || k.startsWith("/api/v1/admin/overview") || k.startsWith("/api/v1/catalog"));
    },
  });

export function useAdminOrderList() {
  const [status, setStatus] = useState<string>("");
  const [q, setQ] = useState("");
  const [applied, setApplied] = useState("");
  const [page, setPage] = useState(1);
  const list = useAdminOrdersListOrders({ status: (status || undefined) as AdminOrdersListOrdersStatus | undefined, q: applied || undefined, page });
  return {
    list, q, setQ, status, page, setPage,
    setStatus: (s: string) => { setStatus(s); setPage(1); },
    search: () => { setApplied(q.trim()); setPage(1); },
  };
}

export function useAdminOrderDetail(orderId: string) {
  const qc = useQueryClient();
  const order = useAdminOrdersGetOrder(orderId);
  const update = useAdminOrdersSetStatus();
  return {
    order: order.data, isPending: order.isPending, error: order.error, updating: update.isPending,
    setStatus: (status: string, note?: string) =>
      update.mutate(
        { orderId, data: { status: status as never, note: note || null } },
        {
          onSuccess: () => { toast.success(`Order marked ${status}`); void invalidateOps(qc); },
          onError: (e) => { toast.error(errorMessage(e)); void invalidateOps(qc); },
        },
      ),
  };
}

export function useAdminUserList() {
  const qc = useQueryClient();
  const [q, setQ] = useState("");
  const [applied, setApplied] = useState("");
  const [role, setRole] = useState<"" | "admin" | "user">("");
  const [page, setPage] = useState(1);
  const list = useAdminUsersListUsers({ q: applied || undefined, role: role || undefined, page });
  const toggle = useAdminUsersSetActive();
  return {
    list, q, setQ, role, page, setPage, toggling: toggle.isPending,
    setRole: (r: "" | "admin" | "user") => { setRole(r); setPage(1); },
    search: () => { setApplied(q.trim()); setPage(1); },
    setActive: (userId: string, is_active: boolean) =>
      toggle.mutate(
        { userId, data: { is_active } },
        { onSuccess: () => { toast.success(is_active ? "Account reactivated" : "Account deactivated"); void invalidateOps(qc); }, onError: (e) => toast.error(errorMessage(e)) },
      ),
  };
}
