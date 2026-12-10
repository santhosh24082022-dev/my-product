"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import type { AddressIn, AddressOut } from "@repo/api-client";
import { Button } from "@repo/ui/button";
import { Field } from "@repo/ui/field";
import { Input } from "@repo/ui/input";
import { addressSchema, type AddressFormValues } from "../schemas";

const toValues = (a?: AddressOut): AddressFormValues => ({
  full_name: a?.full_name ?? "", phone: a?.phone ?? "", line1: a?.line1 ?? "", line2: a?.line2 ?? "",
  city: a?.city ?? "", state: a?.state ?? "", postal_code: a?.postal_code ?? "", is_default: a?.is_default ?? false,
});

const clean = (v?: string) => (v && v.trim() ? v.trim() : null);

export function AddressForm({
  address, saving, onSave, onCancel,
}: {
  address?: AddressOut;
  saving: boolean;
  onSave: (values: AddressIn) => void;
  onCancel?: () => void;
}) {
  const { register, handleSubmit, formState: { errors } } = useForm<AddressFormValues>({ resolver: zodResolver(addressSchema), defaultValues: toValues(address) });
  const submit = handleSubmit((v) =>
    onSave({ full_name: v.full_name, phone: clean(v.phone), line1: v.line1, line2: clean(v.line2), city: v.city, state: clean(v.state), postal_code: v.postal_code, country: "IN", is_default: v.is_default }),
  );
  return (
    <form onSubmit={submit} noValidate className="grid gap-4 sm:grid-cols-2">
      <Field label="Full name" htmlFor="a-name" error={errors.full_name?.message}>
        <Input id="a-name" autoComplete="name" invalid={!!errors.full_name} {...register("full_name")} />
      </Field>
      <Field label="Phone (optional)" htmlFor="a-phone" error={errors.phone?.message}>
        <Input id="a-phone" type="tel" autoComplete="tel" {...register("phone")} />
      </Field>
      <div className="sm:col-span-2">
        <Field label="Address line 1" htmlFor="a-l1" error={errors.line1?.message}>
          <Input id="a-l1" autoComplete="address-line1" invalid={!!errors.line1} {...register("line1")} />
        </Field>
      </div>
      <div className="sm:col-span-2">
        <Field label="Address line 2 (optional)" htmlFor="a-l2">
          <Input id="a-l2" autoComplete="address-line2" {...register("line2")} />
        </Field>
      </div>
      <Field label="City" htmlFor="a-city" error={errors.city?.message}>
        <Input id="a-city" autoComplete="address-level2" invalid={!!errors.city} {...register("city")} />
      </Field>
      <Field label="State (optional)" htmlFor="a-state">
        <Input id="a-state" autoComplete="address-level1" {...register("state")} />
      </Field>
      <Field label="Postal code" htmlFor="a-pin" error={errors.postal_code?.message}>
        <Input id="a-pin" autoComplete="postal-code" inputMode="numeric" invalid={!!errors.postal_code} {...register("postal_code")} />
      </Field>
      <label className="flex items-center gap-2 self-end pb-2 text-sm">
        <input type="checkbox" className="size-4 accent-[var(--primary)]" {...register("is_default")} /> Make this my default address
      </label>
      <div className="flex gap-2 sm:col-span-2">
        <Button type="submit" loading={saving}>{address ? "Save changes" : "Save address"}</Button>
        {onCancel && <Button type="button" variant="outline" onClick={onCancel}>Cancel</Button>}
      </div>
    </form>
  );
}

export function AddressLines({ a }: { a: { full_name: string; phone?: string | null; line1: string; line2?: string | null; city: string; state?: string | null; postal_code: string } }) {
  return (
    <address className="text-sm not-italic leading-relaxed">
      <span className="font-medium">{a.full_name}</span>
      {a.phone && <span className="text-muted-foreground"> · {a.phone}</span>}
      <br />
      {a.line1}{a.line2 ? `, ${a.line2}` : ""}
      <br />
      {a.city}{a.state ? `, ${a.state}` : ""} {a.postal_code}
    </address>
  );
}
