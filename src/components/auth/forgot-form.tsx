"use client";

import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2, MailCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/ui/form-field";
import { forgotSchema, type ForgotValues } from "@/lib/validation/auth";
import { forgotPasswordAction } from "@/server/actions/auth";

export function ForgotForm() {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<ForgotValues>({ resolver: zodResolver(forgotSchema), defaultValues: { email: "" } });

  if (sent) {
    return (
      <div className="rounded-lg border bg-card p-5 text-sm">
        <MailCheck className="mb-3 size-6 text-primary" />
        <p className="font-medium">Check your inbox</p>
        <p className="mt-1 text-muted-foreground">If an account exists for that email, a reset link is on its way.</p>
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSubmit((v) => {
        setError(null);
        startTransition(async () => {
          const res = await forgotPasswordAction(v);
          if (!res.ok) return setError(res.error);
          setSent(true);
        });
      })}
      className="grid gap-4"
      noValidate
    >
      {error && <p role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
      <Field label="Email" htmlFor="email" error={errors.email?.message}>
        <Input id="email" type="email" autoComplete="email" aria-invalid={!!errors.email} {...register("email")} />
      </Field>
      <Button type="submit" disabled={pending}>
        {pending && <Loader2 className="animate-spin" />} Send reset link
      </Button>
    </form>
  );
}
