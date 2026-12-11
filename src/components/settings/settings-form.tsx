"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ImageIcon, Loader2, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Field } from "@/components/ui/form-field";
import { CURRENCIES } from "@/lib/money";
import { LOGO_MAX_BYTES, LOGO_TYPES, profileSchema, type ProfileValues } from "@/lib/validation/profile";
import { removeLogoAction, updateProfileAction, uploadLogoAction } from "@/server/actions/profile";

export function SettingsForm({ defaults, email, logoUrl }: { defaults: ProfileValues; email: string; logoUrl: string | null }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [logoPending, startLogo] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const {
    register,
    handleSubmit,
    setError: setFieldError,
    formState: { errors },
  } = useForm<ProfileValues>({ resolver: zodResolver(profileSchema), defaultValues: defaults });

  const onSubmit = handleSubmit((values) => {
    setError(null);
    startTransition(async () => {
      const res = await updateProfileAction(values);
      if (!res.ok) {
        setError(res.error);
        for (const [k, m] of Object.entries(res.fieldErrors ?? {})) setFieldError(k as keyof ProfileValues, { message: m });
        return;
      }
      toast.success("Settings saved");
      router.refresh();
    });
  });

  function onFile(file: File | undefined) {
    if (!file) return;
    if (!(LOGO_TYPES as readonly string[]).includes(file.type)) return void toast.error("Use a PNG, JPEG or WebP image.");
    if (file.size > LOGO_MAX_BYTES) return void toast.error("The logo must be 2 MB or smaller.");
    const fd = new FormData();
    fd.set("logo", file);
    startLogo(async () => {
      const res = await uploadLogoAction(fd);
      if (!res.ok) return void toast.error(res.error);
      toast.success("Logo updated");
      router.refresh();
    });
    if (fileRef.current) fileRef.current.value = "";
  }

  return (
    <div className="grid max-w-3xl gap-6">
      <Card>
        <CardHeader>
          <CardTitle>Company logo</CardTitle>
          <CardDescription>Shown on invoices, the public invoice page and PDFs. PNG, JPEG or WebP, up to 2 MB (WebP logos are not embedded in PDFs).</CardDescription>
        </CardHeader>
        <CardContent className="flex items-center gap-4">
          <div className="flex size-20 items-center justify-center overflow-hidden rounded-lg border bg-muted">
            {logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={logoUrl} alt="Company logo" className="size-full object-contain" />
            ) : (
              <ImageIcon className="size-6 text-muted-foreground" />
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            <input ref={fileRef} type="file" accept={LOGO_TYPES.join(",")} className="sr-only" id="logo-input" onChange={(e) => onFile(e.target.files?.[0])} />
            <Button type="button" variant="outline" disabled={logoPending} onClick={() => fileRef.current?.click()}>
              {logoPending ? <Loader2 className="animate-spin" /> : <Upload />} {logoUrl ? "Replace" : "Upload logo"}
            </Button>
            {logoUrl && (
              <Button
                type="button"
                variant="ghost"
                disabled={logoPending}
                onClick={() =>
                  startLogo(async () => {
                    const res = await removeLogoAction();
                    if (!res.ok) return void toast.error(res.error);
                    toast.success("Logo removed");
                    router.refresh();
                  })
                }
              >
                <Trash2 /> Remove
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      <form onSubmit={onSubmit} className="grid gap-6" noValidate>
        {error && <p role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
        <Card>
          <CardHeader><CardTitle>Profile & company</CardTitle><CardDescription>These details appear on your invoices.</CardDescription></CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <Field label="Full name *" htmlFor="full_name" error={errors.full_name?.message}><Input id="full_name" {...register("full_name")} /></Field>
            <Field label="Email" htmlFor="email" hint="Sign-in email (cannot be changed here)."><Input id="email" value={email} disabled readOnly /></Field>
            <Field label="Company name" htmlFor="company_name" error={errors.company_name?.message}><Input id="company_name" {...register("company_name")} /></Field>
            <Field label="Phone" htmlFor="phone" error={errors.phone?.message}><Input id="phone" {...register("phone")} /></Field>
            <Field label="Company address" htmlFor="company_address" error={errors.company_address?.message} className="sm:col-span-2"><Textarea id="company_address" rows={3} {...register("company_address")} /></Field>
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Invoice defaults</CardTitle><CardDescription>Applied to new invoices.</CardDescription></CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-3">
            <Field label="Default currency" htmlFor="default_currency" error={errors.default_currency?.message} hint="Also used for dashboard totals.">
              <Select id="default_currency" {...register("default_currency")}>{CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}</Select>
            </Field>
            <Field label="Invoice prefix" htmlFor="invoice_prefix" error={errors.invoice_prefix?.message} hint="Applies to new invoices, e.g. INV-0001."><Input id="invoice_prefix" {...register("invoice_prefix")} /></Field>
            <Field label="Default tax rate (%)" htmlFor="default_tax_rate" error={errors.default_tax_rate?.message}><Input id="default_tax_rate" inputMode="decimal" {...register("default_tax_rate")} /></Field>
            <Field label="Payment instructions" htmlFor="payment_instructions" error={errors.payment_instructions?.message} hint="Prefilled into new invoices and printed on every PDF." className="sm:col-span-3">
              <Textarea id="payment_instructions" rows={3} {...register("payment_instructions")} />
            </Field>
          </CardContent>
        </Card>
        <div><Button type="submit" disabled={pending}>{pending && <Loader2 className="animate-spin" />} Save settings</Button></div>
      </form>
    </div>
  );
}
