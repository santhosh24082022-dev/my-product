"use client";

import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  errorMessage,
  useAddressesCreateAddress,
  useAddressesDeleteAddress,
  useAddressesListAddresses,
  useAddressesUpdateAddress,
  type AddressIn,
  type AddressOut,
} from "@repo/api-client";
import { useAuth } from "../../auth/providers/auth-provider";
import { invalidateShop } from "../invalidate";

export function useAddresses() {
  const qc = useQueryClient();
  const { status } = useAuth();
  const list = useAddressesListAddresses({ query: { enabled: status === "authenticated" } });
  const create = useAddressesCreateAddress();
  const update = useAddressesUpdateAddress();
  const del = useAddressesDeleteAddress();
  const done = () => invalidateShop(qc, ["/api/v1/addresses"]);
  const fail = (e: unknown) => toast.error(errorMessage(e));

  return {
    addresses: list.data,
    isPending: list.isPending,
    error: list.error,
    saving: create.isPending || update.isPending,
    /** Resolves with the saved address so checkout can select it. */
    save: async (values: AddressIn, id?: string): Promise<AddressOut | null> => {
      try {
        const saved = id ? await update.mutateAsync({ addressId: id, data: values }) : await create.mutateAsync({ data: values });
        await done();
        toast.success(id ? "Address updated" : "Address saved");
        return saved;
      } catch (e) {
        fail(e);
        return null;
      }
    },
    remove: (id: string) => del.mutate({ addressId: id }, { onSuccess: () => { toast.success("Address removed"); done(); }, onError: fail }),
    removing: del.isPending,
  };
}
