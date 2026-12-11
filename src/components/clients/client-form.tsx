"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Field } from "@/components/ui/form-field";
import { clientSchema, type ClientValues } from "@/lib/validation/client";
import { createClientAction, updateClientAction } from "@/server/actions/clients";

export function ClientForm({ clientId, defaults }: { clientId?: string; defaults?: Partial<ClientValues> }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    setError: setFieldError,
    formState: { errors },
  } = useForm<ClientValues>({
    resolver: zodResolver(clientSchema),
    defaultValues: { name: "", email: "", company_name: "", phone: "", address: "", notes: "", ...defaults },
  });

  const onSubmit = handleSubmit((values) => {
    setError(null);
    startTransition(async () => {
      const res = clientId ? await updateClientAction(clientId, values) : await createClientAction(values);
      if (!res.ok) {
        setError(res.error);
        for (const [k, m] of Object.entries(res.fieldErrors ?? {})) setFieldError(k as keyof ClientValues, { message: m });
        return;
      }
      toast.success(clientId ? "Client updated" : "Client created");
      router.push(`/clients/${res.data.id}`);
      router.refresh();
    });
  });

  return (
    <form onSubmit={onSubmit} className="grid max-w-2xl gap-4" noValidate>
      {error && <p role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Name *" htmlFor="name" error={errors.name?.message}>
          <Input id="name" aria-invalid={!!errors.name} {...register("name")} />
        </Field>
        <Field label="Company" htmlFor="company_name" error={errors.company_name?.message}>
          <Input id="company_name" {...register("company_name")} />
        </Field>
        <Field label="Email" htmlFor="email" error={errors.email?.message} hint="Used when you send invoices by email.">
          <Input id="email" type="email" aria-invalid={!!errors.email} {...register("email")} />
        </Field>
        <Field label="Phone" htmlFor="phone" error={errors.phone?.message}>
          <Input id="phone" {...register("phone")} />
        </Field>
      </div>
      <Field label="Address" htmlFor="address" error={errors.address?.message}>
        <Textarea id="address" rows={2} {...register("address")} />
      </Field>
      <Field label="Notes" htmlFor="notes" error={errors.notes?.message} hint="Private — never shown to the client.">
        <Textarea id="notes" rows={3} {...register("notes")} />
      </Field>
      <div className="flex gap-2">
        <Button type="submit" disabled={pending}>{pending && <Loader2 className="animate-spin" />} {clientId ? "Save changes" : "Create client"}</Button>
        <Button asChild variant="outline"><Link href={clientId ? `/clients/${clientId}` : "/clients"}>Cancel</Link></Button>
      </div>
    </form>
  );
}
