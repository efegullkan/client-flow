"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useFieldArray, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Field } from "@/components/ui/form-field";
import { invoiceSchema, type InvoiceValues } from "@/lib/validation/invoice";
import { calculateInvoice } from "@/lib/invoice-calc";
import { CURRENCIES, formatMoney } from "@/lib/money";
import { createInvoiceAction, updateInvoiceAction } from "@/server/actions/invoices";

interface Props {
  invoiceId?: string;
  clients: { id: string; name: string }[];
  projects: { id: string; name: string; client_id: string }[];
  defaults: InvoiceValues;
}

const safe = (v: string | undefined) => (v && /^\d*\.?\d*$/.test(v) && v !== "." ? v : "0");

export function InvoiceForm({ invoiceId, clients, projects, defaults }: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const {
    register,
    control,
    handleSubmit,
    setError: setFieldError,
    setValue,
    getValues,
    formState: { errors },
  } = useForm<InvoiceValues>({ resolver: zodResolver(invoiceSchema), defaultValues: defaults });
  const { fields, append, remove } = useFieldArray({ control, name: "items" });

  const items = useWatch({ control, name: "items" });
  const taxRate = useWatch({ control, name: "tax_rate" });
  const discount = useWatch({ control, name: "discount_amount" });
  const currency = useWatch({ control, name: "currency" });
  const clientId = useWatch({ control, name: "client_id" });

  // Live preview only. The server recalculates everything with the same function on save.
  const calc = useMemo(
    () => calculateInvoice((items ?? []).map((i) => ({ quantity: safe(i?.quantity), unit_price: safe(i?.unit_price) })), safe(taxRate), safe(discount)),
    [items, taxRate, discount],
  );
  const clientProjects = projects.filter((p) => p.client_id === clientId);

  const onSubmit = handleSubmit((values) => {
    setError(null);
    startTransition(async () => {
      const res = invoiceId ? await updateInvoiceAction(invoiceId, values) : await createInvoiceAction(values);
      if (!res.ok) {
        setError(res.error);
        for (const [k, m] of Object.entries(res.fieldErrors ?? {})) setFieldError(k as keyof InvoiceValues, { message: m });
        return;
      }
      toast.success(invoiceId ? "Invoice updated" : "Draft invoice created");
      router.push(`/invoices/${res.data.id}`);
      router.refresh();
    });
  });

  const itemsError = errors.items?.root?.message ?? errors.items?.message;

  return (
    <form onSubmit={onSubmit} className="grid gap-6" noValidate>
      {error && <p role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
      {clients.length === 0 && (
        <p className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
          You need a client first. <Link href="/clients/new" className="font-medium underline">Add a client</Link>.
        </p>
      )}

      <Card>
        <CardHeader><CardTitle>Invoice details</CardTitle></CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <Field label="Client *" htmlFor="client_id" error={errors.client_id?.message}>
            <Select
              id="client_id"
              aria-invalid={!!errors.client_id}
              {...register("client_id", {
                onChange: () => {
                  const pid = getValues("project_id");
                  if (pid && !projects.some((p) => p.id === pid && p.client_id === getValues("client_id"))) setValue("project_id", "");
                },
              })}
            >
              <option value="">Select a client…</option>
              {clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </Select>
          </Field>
          <Field label="Project (optional)" htmlFor="project_id" error={errors.project_id?.message}>
            <Select id="project_id" disabled={!clientId} {...register("project_id")}>
              <option value="">No project</option>
              {clientProjects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </Select>
          </Field>
          <Field label="Title *" htmlFor="title" error={errors.title?.message} className="sm:col-span-2">
            <Input id="title" placeholder="e.g. Website redesign – milestone 1" aria-invalid={!!errors.title} {...register("title")} />
          </Field>
          <Field label="Description" htmlFor="description" error={errors.description?.message} className="sm:col-span-2">
            <Textarea id="description" rows={2} {...register("description")} />
          </Field>
          <Field label="Issue date *" htmlFor="issue_date" error={errors.issue_date?.message}>
            <Input id="issue_date" type="date" aria-invalid={!!errors.issue_date} {...register("issue_date")} />
          </Field>
          <Field label="Due date *" htmlFor="due_date" error={errors.due_date?.message}>
            <Input id="due_date" type="date" aria-invalid={!!errors.due_date} {...register("due_date")} />
          </Field>
          <Field label="Currency" htmlFor="currency" error={errors.currency?.message}>
            <Select id="currency" {...register("currency")}>
              {CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </Select>
          </Field>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Line items</CardTitle></CardHeader>
        <CardContent className="grid gap-3">
          <div className="hidden grid-cols-[1fr_90px_120px_110px_36px] gap-2 px-1 text-xs font-medium text-muted-foreground uppercase sm:grid">
            <span>Description</span><span>Qty</span><span>Unit price</span><span className="text-right">Amount</span><span />
          </div>
          {fields.map((field, idx) => (
            <div key={field.id} className="grid gap-2 rounded-lg border p-3 sm:grid-cols-[1fr_90px_120px_110px_36px] sm:items-start sm:border-0 sm:p-0">
              <div>
                <Input aria-label={`Item ${idx + 1} description`} placeholder="Description" aria-invalid={!!errors.items?.[idx]?.description} {...register(`items.${idx}.description`)} />
                {errors.items?.[idx]?.description && <p role="alert" className="mt-1 text-xs text-destructive">{errors.items[idx]?.description?.message}</p>}
              </div>
              <div>
                <Input aria-label={`Item ${idx + 1} quantity`} inputMode="decimal" placeholder="Qty" aria-invalid={!!errors.items?.[idx]?.quantity} {...register(`items.${idx}.quantity`)} />
                {errors.items?.[idx]?.quantity && <p role="alert" className="mt-1 text-xs text-destructive">{errors.items[idx]?.quantity?.message}</p>}
              </div>
              <div>
                <Input aria-label={`Item ${idx + 1} unit price`} inputMode="decimal" placeholder="0.00" aria-invalid={!!errors.items?.[idx]?.unit_price} {...register(`items.${idx}.unit_price`)} />
                {errors.items?.[idx]?.unit_price && <p role="alert" className="mt-1 text-xs text-destructive">{errors.items[idx]?.unit_price?.message}</p>}
              </div>
              <div className="flex h-9 items-center justify-between text-sm font-medium tabular-nums sm:justify-end">
                <span className="text-xs text-muted-foreground sm:hidden">Amount</span>
                {formatMoney(calc.items[idx]?.total ?? "0", currency)}
              </div>
              <Button type="button" variant="ghost" size="icon" aria-label={`Remove item ${idx + 1}`} disabled={fields.length === 1} onClick={() => remove(idx)}>
                <Trash2 />
              </Button>
            </div>
          ))}
          {itemsError && <p role="alert" className="text-xs text-destructive">{itemsError}</p>}
          <div>
            <Button type="button" variant="outline" size="sm" onClick={() => append({ description: "", quantity: "1", unit_price: "" })}>
              <Plus /> Add line item
            </Button>
          </div>

          <div className="mt-4 ml-auto grid w-full gap-3 border-t pt-4 sm:w-80">
            <div className="grid grid-cols-2 gap-3">
              <Field label="Tax rate (%)" htmlFor="tax_rate" error={errors.tax_rate?.message}>
                <Input id="tax_rate" inputMode="decimal" aria-invalid={!!errors.tax_rate} {...register("tax_rate")} />
              </Field>
              <Field label="Discount" htmlFor="discount_amount" error={errors.discount_amount?.message}>
                <Input id="discount_amount" inputMode="decimal" placeholder="0.00" aria-invalid={!!errors.discount_amount} {...register("discount_amount")} />
              </Field>
            </div>
            <dl className="grid gap-1.5 text-sm">
              <div className="flex justify-between"><dt className="text-muted-foreground">Subtotal</dt><dd className="tabular-nums">{formatMoney(calc.subtotal, currency)}</dd></div>
              {Number(calc.discount_amount) > 0 && <div className="flex justify-between"><dt className="text-muted-foreground">Discount</dt><dd className="tabular-nums">−{formatMoney(calc.discount_amount, currency)}</dd></div>}
              <div className="flex justify-between"><dt className="text-muted-foreground">Tax</dt><dd className="tabular-nums">{formatMoney(calc.tax_amount, currency)}</dd></div>
              <div className="mt-1 flex justify-between border-t pt-2 text-base font-semibold"><dt>Total</dt><dd className="tabular-nums" data-testid="invoice-total">{formatMoney(calc.total, currency)}</dd></div>
            </dl>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Notes</CardTitle></CardHeader>
        <CardContent>
          <Field label="Notes & payment instructions" htmlFor="notes" error={errors.notes?.message} hint="Shown to the client on the invoice and PDF.">
            <Textarea id="notes" rows={3} {...register("notes")} />
          </Field>
        </CardContent>
      </Card>

      <div className="flex gap-2">
        <Button type="submit" disabled={pending || clients.length === 0}>{pending && <Loader2 className="animate-spin" />} {invoiceId ? "Save changes" : "Save draft"}</Button>
        <Button asChild variant="outline"><Link href={invoiceId ? `/invoices/${invoiceId}` : "/invoices"}>Cancel</Link></Button>
      </div>
    </form>
  );
}
