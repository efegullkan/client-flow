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
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Field } from "@/components/ui/form-field";
import { PROJECT_STATUS_LABELS } from "@/components/shared/status-badge";
import { projectSchema, PROJECT_STATUSES, type ProjectValues } from "@/lib/validation/project";
import { createProjectAction, updateProjectAction } from "@/server/actions/projects";

export function ProjectForm({ projectId, clients, defaults }: { projectId?: string; clients: { id: string; name: string }[]; defaults?: Partial<ProjectValues> }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    setError: setFieldError,
    formState: { errors },
  } = useForm<ProjectValues>({
    resolver: zodResolver(projectSchema),
    defaultValues: { client_id: "", name: "", description: "", status: "planning", start_date: "", due_date: "", budget: "", ...defaults },
  });

  const onSubmit = handleSubmit((values) => {
    setError(null);
    startTransition(async () => {
      const res = projectId ? await updateProjectAction(projectId, values) : await createProjectAction(values);
      if (!res.ok) {
        setError(res.error);
        for (const [k, m] of Object.entries(res.fieldErrors ?? {})) setFieldError(k as keyof ProjectValues, { message: m });
        return;
      }
      toast.success(projectId ? "Project updated" : "Project created");
      router.push(`/projects/${res.data.id}`);
      router.refresh();
    });
  });

  return (
    <form onSubmit={onSubmit} className="grid max-w-2xl gap-4" noValidate>
      {error && <p role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
      {clients.length === 0 && (
        <p className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
          You need a client first. <Link href="/clients/new" className="font-medium underline">Add a client</Link>.
        </p>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Project name *" htmlFor="name" error={errors.name?.message}>
          <Input id="name" aria-invalid={!!errors.name} {...register("name")} />
        </Field>
        <Field label="Client *" htmlFor="client_id" error={errors.client_id?.message}>
          <Select id="client_id" aria-invalid={!!errors.client_id} {...register("client_id")}>
            <option value="">Select a client…</option>
            {clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Select>
        </Field>
        <Field label="Status" htmlFor="status" error={errors.status?.message}>
          <Select id="status" {...register("status")}>
            {PROJECT_STATUSES.map((s) => <option key={s} value={s}>{PROJECT_STATUS_LABELS[s]}</option>)}
          </Select>
        </Field>
        <Field label="Budget" htmlFor="budget" error={errors.budget?.message}>
          <Input id="budget" inputMode="decimal" placeholder="0.00" aria-invalid={!!errors.budget} {...register("budget")} />
        </Field>
        <Field label="Start date" htmlFor="start_date" error={errors.start_date?.message}>
          <Input id="start_date" type="date" {...register("start_date")} />
        </Field>
        <Field label="Due date" htmlFor="due_date" error={errors.due_date?.message}>
          <Input id="due_date" type="date" aria-invalid={!!errors.due_date} {...register("due_date")} />
        </Field>
      </div>
      <Field label="Description" htmlFor="description" error={errors.description?.message}>
        <Textarea id="description" rows={4} {...register("description")} />
      </Field>
      <div className="flex gap-2">
        <Button type="submit" disabled={pending || clients.length === 0}>{pending && <Loader2 className="animate-spin" />} {projectId ? "Save changes" : "Create project"}</Button>
        <Button asChild variant="outline"><Link href={projectId ? `/projects/${projectId}` : "/projects"}>Cancel</Link></Button>
      </div>
    </form>
  );
}
