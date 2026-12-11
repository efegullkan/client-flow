"use server";

import { revalidatePath } from "next/cache";
import { getProfile, requireUser } from "@/server/auth";
import { uuid } from "@/lib/validation/common";
import { fail, ok, type ActionResult } from "@/server/action-result";
import { friendlyDbError } from "@/server/db-errors";
import {
  duplicateValues,
  emailInvoiceToClient,
  emailResultMessage,
  loadInvoiceWithRelations,
  saveInvoice,
  setStatus,
} from "@/server/services/invoice-service";
import { expireOpenCheckoutSessions } from "@/server/stripe/checkout";

function revalidateInvoice(id?: string) {
  revalidatePath("/invoices");
  revalidatePath("/dashboard");
  if (id) revalidatePath(`/invoices/${id}`);
}

export async function createInvoiceAction(input: unknown): Promise<ActionResult<{ id: string }>> {
  const { supabase } = await requireUser();
  const res = await saveInvoice(supabase, null, input);
  if (!res.ok) return fail(res.error, res.fieldErrors);
  revalidateInvoice();
  return ok(res.data);
}

export async function updateInvoiceAction(id: string, input: unknown): Promise<ActionResult<{ id: string }>> {
  const { supabase } = await requireUser();
  if (!uuid.safeParse(id).success) return fail("Invalid invoice.");
  const res = await saveInvoice(supabase, id, input);
  if (!res.ok) return fail(res.error, res.fieldErrors);
  revalidateInvoice(id);
  return ok(res.data);
}

export async function deleteInvoiceAction(id: string): Promise<ActionResult> {
  const { supabase } = await requireUser();
  if (!uuid.safeParse(id).success) return fail("Invalid invoice.");
  const { data: inv } = await supabase.from("invoices").select("status").eq("id", id).maybeSingle();
  if (!inv) return fail("Invoice not found.");
  if ((inv as { status: string }).status !== "draft") return fail("Only draft invoices can be deleted. Cancel the invoice instead.");
  const { error } = await supabase.from("invoices").delete().eq("id", id);
  if (error) return fail(friendlyDbError("invoice.delete", error, "Could not delete the invoice."));
  revalidateInvoice();
  return ok();
}

export async function duplicateInvoiceAction(id: string): Promise<ActionResult<{ id: string }>> {
  const { supabase } = await requireUser();
  if (!uuid.safeParse(id).success) return fail("Invalid invoice.");
  const loaded = await loadInvoiceWithRelations(supabase, id);
  if (!loaded) return fail("Invoice not found.");
  const res = await saveInvoice(supabase, null, duplicateValues(loaded.invoice, loaded.items));
  if (!res.ok) return fail(res.error);
  revalidateInvoice();
  return ok(res.data);
}

export async function markInvoiceSentAction(id: string): Promise<ActionResult<{ message: string; level: "success" | "warning" }>> {
  const { supabase } = await requireUser();
  const profile = await getProfile();
  if (!uuid.safeParse(id).success) return fail("Invalid invoice.");
  const res = await setStatus(supabase, id, "sent");
  if (!res.ok) return fail(res.error);
  const email = await emailInvoiceToClient(supabase, id, profile, "sent");
  const msg = emailResultMessage(email);
  revalidateInvoice(id);
  return ok({ level: msg.level, message: `Invoice marked as sent. ${msg.text}` });
}

export async function sendReminderAction(id: string): Promise<ActionResult<{ message: string; level: "success" | "warning" }>> {
  const { supabase } = await requireUser();
  const profile = await getProfile();
  if (!uuid.safeParse(id).success) return fail("Invalid invoice.");
  const { data } = await supabase.from("invoices").select("status, due_date").eq("id", id).maybeSingle();
  if (!data) return fail("Invoice not found.");
  const inv = data as { status: "draft" | "sent" | "paid" | "overdue" | "cancelled"; due_date: string };
  if (inv.status !== "sent" && inv.status !== "overdue") return fail("Reminders can only be sent for unpaid, sent invoices.");
  const email = await emailInvoiceToClient(supabase, id, profile, "reminder");
  const msg = emailResultMessage(email);
  return ok({ level: msg.level, message: msg.text.replace("Email delivered to the client.", "Reminder sent to the client.") });
}

export async function cancelInvoiceAction(id: string): Promise<ActionResult> {
  const { supabase } = await requireUser();
  if (!uuid.safeParse(id).success) return fail("Invalid invoice.");
  const res = await setStatus(supabase, id, "cancelled");
  if (!res.ok) return fail(res.error);
  // Best effort: close any open Stripe Checkout sessions so a cancelled invoice cannot be paid.
  await expireOpenCheckoutSessions(id).catch(() => undefined);
  revalidateInvoice(id);
  return ok();
}
