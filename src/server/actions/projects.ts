"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/server/auth";
import { projectSchema } from "@/lib/validation/project";
import { emptyToNull, uuid } from "@/lib/validation/common";
import { toDbMoney } from "@/lib/money";
import { fail, ok, zodFail, type ActionResult } from "@/server/action-result";
import { friendlyDbError } from "@/server/db-errors";

function toRow(v: ReturnType<typeof projectSchema.parse>) {
  return {
    client_id: v.client_id,
    name: v.name,
    description: emptyToNull(v.description),
    status: v.status,
    start_date: emptyToNull(v.start_date),
    due_date: emptyToNull(v.due_date),
    budget: v.budget ? toDbMoney(v.budget) : null,
  };
}

export async function createProjectAction(input: unknown): Promise<ActionResult<{ id: string }>> {
  const { supabase, user } = await requireUser();
  const parsed = projectSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  const { data, error } = await supabase.from("projects").insert({ ...toRow(parsed.data), user_id: user.id }).select("id").single();
  if (error || !data) return fail(friendlyDbError("projects.create", error, "Could not create the project. Make sure the client exists."));
  revalidatePath("/projects");
  return ok({ id: data.id as string });
}

export async function updateProjectAction(id: string, input: unknown): Promise<ActionResult<{ id: string }>> {
  const { supabase } = await requireUser();
  if (!uuid.safeParse(id).success) return fail("Invalid project.");
  const parsed = projectSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  const { data, error } = await supabase.from("projects").update(toRow(parsed.data)).eq("id", id).select("id").maybeSingle();
  if (error) return fail(friendlyDbError("projects.update", error, "Could not save the project."));
  if (!data) return fail("Project not found.");
  revalidatePath("/projects");
  revalidatePath(`/projects/${id}`);
  return ok({ id });
}

export async function updateProjectStatusAction(id: string, status: string): Promise<ActionResult> {
  const { supabase } = await requireUser();
  const parsed = projectSchema.shape.status.safeParse(status);
  if (!uuid.safeParse(id).success || !parsed.success) return fail("Invalid request.");
  const { data, error } = await supabase.from("projects").update({ status: parsed.data }).eq("id", id).select("id").maybeSingle();
  if (error) return fail(friendlyDbError("projects.status", error));
  if (!data) return fail("Project not found.");
  revalidatePath("/projects");
  revalidatePath(`/projects/${id}`);
  return ok();
}

export async function deleteProjectAction(id: string): Promise<ActionResult> {
  const { supabase } = await requireUser();
  if (!uuid.safeParse(id).success) return fail("Invalid project.");
  // Invoices keep existing: project_id is set to NULL by the foreign key.
  const { error } = await supabase.from("projects").delete().eq("id", id);
  if (error) return fail(friendlyDbError("projects.delete", error, "Could not delete the project."));
  revalidatePath("/projects");
  return ok();
}
