"use client";

import { useState } from "react";
import { Card } from "@repo/ui/card";
import { Button } from "@repo/ui/button";
import { Skeleton } from "@repo/ui/skeleton";
import { Badge } from "../../catalog/views/ui";
import { useAuthGuard } from "../../auth/controllers/use-auth-guard";
import { useAddresses } from "../controllers/use-addresses";
import { AddressForm, AddressLines } from "./address-form";
import { BACK_TO_ACCOUNT, PageShell } from "./ui";

export function AddressesView() {
  const { allowed } = useAuthGuard();
  const { addresses, isPending, saving, save, remove, removing } = useAddresses();
  const [editing, setEditing] = useState<number | "new" | null>(null);

  if (!allowed || isPending) return <PageShell title="My addresses" back={BACK_TO_ACCOUNT}><Skeleton className="h-32" /></PageShell>;
  return (
    <PageShell title="My addresses" back={BACK_TO_ACCOUNT}>
      {editing === "new" ? (
        <Card><AddressForm saving={saving} onCancel={() => setEditing(null)} onSave={async (v) => { if (await save(v)) setEditing(null); }} /></Card>
      ) : (
        <Button onClick={() => setEditing("new")}>Add a new address</Button>
      )}
      {addresses?.length === 0 && editing !== "new" && <p className="text-sm text-muted-foreground">You haven&apos;t saved an address yet.</p>}
      <ul className="grid gap-3 sm:grid-cols-2">
        {addresses?.map((a) => (
          <li key={a.id}>
            <Card className="space-y-3 p-4">
              {editing === a.id ? (
                <AddressForm address={a} saving={saving} onCancel={() => setEditing(null)} onSave={async (v) => { if (await save(v, a.id)) setEditing(null); }} />
              ) : (
                <>
                  {a.is_default && <Badge tone="ok">Default</Badge>}
                  <AddressLines a={a} />
                  <div className="flex gap-3 text-sm">
                    <button type="button" className="text-primary hover:underline" onClick={() => setEditing(a.id)}>Edit</button>
                    <button type="button" disabled={removing} className="text-destructive hover:underline" onClick={() => { if (window.confirm("Remove this address?")) remove(a.id); }}>Remove</button>
                  </div>
                </>
              )}
            </Card>
          </li>
        ))}
      </ul>
    </PageShell>
  );
}
