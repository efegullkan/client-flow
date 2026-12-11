"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/server/auth";
import { clientSchema } from "@/lib/validation/client";
import { emptyToNull, uuid } from "@/lib/validation/common";
import { fail, ok, zodFail, type ActionResult } from "@/server/action-result";
import { friendlyDbError } from "@/server/db-errors";

function toRow(v: ReturnType<typeof clientSchema.parse>) {
  return {
    name: v.name,
    email: emptyToNull(v.email),
    company_name: emptyToNull(v.company_name),
    phone: emptyToNull(v.phone),
    address: emptyToNull(v.address),
    notes: emptyToNull(v.notes),
  };
}

export async function createClientAction(input: unknown): Promise<ActionResult<{ id: string }>> {
  const { supabase, user } = await requireUser();
  const parsed = clientSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  const { data, error } = await supabase.from("clients").insert({ ...toRow(parsed.data), user_id: user.id }).select("id").single();
  if (error || !data) return fail(friendlyDbError("clients.create", error, "Could not create the client."));
  revalidatePath("/clients");
  return ok({ id: data.id as string });
}

export async function updateClientAction(id: string, input: unknown): Promise<ActionResult<{ id: string }>> {
  const { supabase } = await requireUser();
  if (!uuid.safeParse(id).success) return fail("Invalid client.");
  const parsed = clientSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  const { data, error } = await supabase.from("clients").update(toRow(parsed.data)).eq("id", id).select("id").maybeSingle();
  if (error) return fail(friendlyDbError("clients.update", error, "Could not save the client."));
  if (!data) return fail("Client not found.");
  revalidatePath("/clients");
  revalidatePath(`/clients/${id}`);
  return ok({ id });
}

export async function deleteClientAction(id: string): Promise<ActionResult> {
  const { supabase } = await requireUser();
  if (!uuid.safeParse(id).success) return fail("Invalid client.");
  const [projects, invoices] = await Promise.all([
    supabase.from("projects").select("id", { count: "exact", head: true }).eq("client_id", id),
    supabase.from("invoices").select("id", { count: "exact", head: true }).eq("client_id", id),
  ]);
  const p = projects.count ?? 0;
  const i = invoices.count ?? 0;
  if (p > 0 || i > 0) {
    return fail(`This client has ${p} project${p === 1 ? "" : "s"} and ${i} invoice${i === 1 ? "" : "s"}. Remove or reassign them before deleting the client.`);
  }
  const { error } = await supabase.from("clients").delete().eq("id", id);
  if (error) return fail(friendlyDbError("clients.delete", error, "Could not delete the client."));
  revalidatePath("/clients");
  return ok();
}
