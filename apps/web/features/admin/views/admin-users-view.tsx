"use client";

import { Card } from "@repo/ui/card";
import { Input } from "@repo/ui/input";
import { Select } from "@repo/ui/select";
import { Skeleton } from "@repo/ui/skeleton";
import { formatPrice } from "../../../lib/money";
import { Badge, Pager } from "../../catalog/views/ui";
import { useAuth } from "../../auth/providers/auth-provider";
import { useAdminUserList } from "../controllers/use-admin-orders";

export function AdminUsersView() {
  const { user: me } = useAuth();
  const { list, q, setQ, role, setRole, page, setPage, search, setActive, toggling } = useAdminUserList();
  const data = list.data;
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight">Users</h1>
      <form onSubmit={(e) => { e.preventDefault(); search(); }} className="flex flex-col gap-2 sm:flex-row">
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name, phone or email" aria-label="Search users" className="sm:max-w-xs" />
        <Select aria-label="Role" value={role} onChange={(e) => setRole(e.target.value as "" | "admin" | "user")}>
          <option value="">All roles</option><option value="user">Customers</option><option value="admin">Admins</option>
        </Select>
        <button type="submit" className="h-10 rounded-lg border border-border px-4 text-sm hover:bg-muted">Search</button>
      </form>
      <Card className="overflow-x-auto p-0">
        {list.isPending ? (
          <div className="space-y-2 p-4"><Skeleton className="h-12" /><Skeleton className="h-12" /></div>
        ) : list.isError ? (
          <p role="alert" className="p-6 text-sm text-destructive">Couldn&apos;t load users. Try again.</p>
        ) : data && data.items.length === 0 ? (
          <p className="p-6 text-sm text-muted-foreground">No users match.</p>
        ) : (
          <table className="w-full text-left text-sm">
            <thead className="border-b border-border text-muted-foreground">
              <tr><th className="px-4 py-3 font-medium">User</th><th className="px-4 py-3 font-medium">Role</th><th className="px-4 py-3 font-medium">Joined</th><th className="px-4 py-3 font-medium">Orders</th><th className="px-4 py-3 font-medium">Spent</th><th className="px-4 py-3 font-medium">Status</th><th className="px-4 py-3" /></tr>
            </thead>
            <tbody>
              {data?.items.map((u) => (
                <tr key={u.id} className="border-b border-border last:border-0">
                  <td className="px-4 py-3"><div className="font-medium">{u.full_name ?? "—"}</div><div className="text-xs text-muted-foreground">{u.phone ?? u.email}</div></td>
                  <td className="px-4 py-3"><Badge tone={u.role_name === "admin" ? "warn" : "muted"}>{u.role_name}</Badge></td>
                  <td className="whitespace-nowrap px-4 py-3 text-muted-foreground">{new Date(u.created_at).toLocaleDateString(undefined, { dateStyle: "medium" })}</td>
                  <td className="px-4 py-3">{u.order_count}</td>
                  <td className="px-4 py-3">{formatPrice(u.total_spent)}</td>
                  <td className="px-4 py-3"><Badge tone={u.is_active ? "ok" : "muted"}>{u.is_active ? "Active" : "Deactivated"}</Badge></td>
                  <td className="whitespace-nowrap px-4 py-3 text-right">
                    {u.id !== me?.id && (
                      <button type="button" disabled={toggling} className={u.is_active ? "text-destructive hover:underline" : "text-primary hover:underline"}
                        onClick={() => { if (!u.is_active || window.confirm(`Deactivate ${u.full_name ?? "this user"}? They'll be signed out immediately.`)) setActive(u.id, !u.is_active); }}>
                        {u.is_active ? "Deactivate" : "Reactivate"}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
      {data && <Pager page={page} pages={data.pages} onPage={setPage} />}
    </div>
  );
}
