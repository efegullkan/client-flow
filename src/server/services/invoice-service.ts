import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { calculateInvoice } from "@/lib/invoice-calc";
import { canTransition, effectiveStatus, type StoredInvoiceStatus } from "@/lib/invoice-status";
import { emptyToNull } from "@/lib/validation/common";
import { invoiceSchema, type InvoiceValues } from "@/lib/validation/invoice";
import type { Invoice, InvoiceItem, Profile } from "@/types/domain";
import { addDaysISO, todayISO } from "@/lib/utils";
import { friendlyDbError } from "@/server/db-errors";
import { invoiceReminderEmail, invoiceSentEmail } from "@/server/email/templates";
import { sendEmail, type EmailResult } from "@/server/email/send";
import { publicInvoiceUrl } from "./invoice-data";

export type ServiceResult<T> = { ok: true; data: T } | { ok: false; error: string; fieldErrors?: Record<string, string> };

/** Pure: turns validated form values into the DB payload with server-calculated money. */
export function buildInvoicePayload(values: InvoiceValues) {
  const calc = calculateInvoice(values.items, values.tax_rate, values.discount_amount || "0");
  const data = {
    client_id: values.client_id,
    project_id: values.project_id || null,
    title: values.title,
    description: emptyToNull(values.description),
    issue_date: values.issue_date,
    due_date: values.due_date,
    currency: values.currency,
    tax_rate: Number(values.tax_rate).toFixed(2),
    notes: emptyToNull(values.notes),
    subtotal: calc.subtotal,
    discount_amount: calc.discount_amount,
    tax_amount: calc.tax_amount,
    total: calc.total,
  };
  const items = values.items.map((it, idx) => ({
    description: it.description,
    quantity: calc.items[idx]!.quantity,
    unit_price: calc.items[idx]!.unit_price,
    total: calc.items[idx]!.total,
  }));
  return { data, items, calc };
}

export async function saveInvoice(supabase: SupabaseClient, invoiceId: string | null, input: unknown): Promise<ServiceResult<{ id: string }>> {
  const parsed = invoiceSchema.safeParse(input);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const k = issue.path.join(".");
      if (!(k in fieldErrors)) fieldErrors[k] = issue.message;
    }
    return { ok: false, error: Object.values(fieldErrors)[0] ?? "Please check the form.", fieldErrors };
  }
  const values = parsed.data;

  // The project (if any) must belong to the selected client. RLS already guarantees ownership.
  if (values.project_id) {
    const { data: project } = await supabase.from("projects").select("client_id").eq("id", values.project_id).maybeSingle();
    if (!project) return { ok: false, error: "Project not found." };
    if ((project as { client_id: string }).client_id !== values.client_id) {
      return { ok: false, error: "The selected project belongs to a different client.", fieldErrors: { project_id: "Project does not belong to this client" } };
    }
  }
  const { data: client } = await supabase.from("clients").select("id").eq("id", values.client_id).maybeSingle();
  if (!client) return { ok: false, error: "Client not found.", fieldErrors: { client_id: "Client not found" } };

  const { data, items } = buildInvoicePayload(values);
  const { data: id, error } = await supabase.rpc("save_invoice", { p_invoice_id: invoiceId, p_data: data, p_items: items });
  if (error || !id) return { ok: false, error: friendlyDbError("invoice.save", error, "Could not save the invoice.") };
  return { ok: true, data: { id: id as string } };
}

export async function loadInvoiceWithRelations(supabase: SupabaseClient, id: string) {
  const { data: invoice } = await supabase
    .from("invoices")
    .select("*, clients(id, name, email, company_name, address), projects(id, name)")
    .eq("id", id)
    .maybeSingle();
  if (!invoice) return null;
  const { data: items } = await supabase.from("invoice_items").select("*").eq("invoice_id", id).order("position");
  return {
    invoice: invoice as unknown as Invoice & { clients: { id: string; name: string; email: string | null; company_name: string | null; address: string | null } | null },
    items: (items ?? []) as InvoiceItem[],
  };
}

export async function setStatus(
  supabase: SupabaseClient,
  invoiceId: string,
  to: StoredInvoiceStatus,
): Promise<ServiceResult<{ from: StoredInvoiceStatus }>> {
  const { data: current } = await supabase.from("invoices").select("status").eq("id", invoiceId).maybeSingle();
  if (!current) return { ok: false, error: "Invoice not found." };
  const from = (current as { status: StoredInvoiceStatus }).status;
  if (!canTransition(from, to, "user")) return { ok: false, error: `An invoice that is ${from} cannot be changed to ${to}.` };
  const { data, error } = await supabase.from("invoices").update({ status: to }).eq("id", invoiceId).eq("status", from).select("id").maybeSingle();
  if (error) return { ok: false, error: friendlyDbError("invoice.status", error, "Could not update the invoice.") };
  if (!data) return { ok: false, error: "The invoice was modified by someone else. Refresh and try again." };
  return { ok: true, data: { from } };
}

export async function emailInvoiceToClient(
  supabase: SupabaseClient,
  invoiceId: string,
  profile: Profile,
  kind: "sent" | "reminder",
): Promise<EmailResult> {
  const loaded = await loadInvoiceWithRelations(supabase, invoiceId);
  if (!loaded) return { status: "failed", reason: "Invoice not found." };
  const { invoice } = loaded;
  const to = invoice.clients?.email;
  if (!to) return { status: "skipped", reason: "The client has no email address." };
  const data = {
    businessName: profile.company_name || profile.full_name || "Your service provider",
    clientName: invoice.clients?.name ?? "there",
    invoiceNumber: invoice.invoice_number,
    title: invoice.title,
    amount: invoice.total,
    currency: invoice.currency,
    dueDate: invoice.due_date,
    publicUrl: publicInvoiceUrl(invoice.public_token),
  };
  const overdue = effectiveStatus(invoice.status, invoice.due_date) === "overdue";
  const mail = kind === "sent" ? invoiceSentEmail(data) : invoiceReminderEmail(data, overdue);
  return sendEmail({ to, ...mail, replyTo: profile.email ?? undefined });
}

export function emailResultMessage(r: EmailResult): { level: "success" | "warning"; text: string } {
  if (r.status === "sent") return { level: "success", text: "Email delivered to the client." };
  if (r.status === "skipped") return { level: "warning", text: `Email not sent: ${r.reason}` };
  return { level: "warning", text: `Email could not be delivered: ${r.reason}` };
}

/** Values for a copy of an existing invoice (new draft, fresh dates). */
export function duplicateValues(invoice: Invoice, items: InvoiceItem[]): InvoiceValues {
  const span = Math.max(
    0,
    Math.round((new Date(`${invoice.due_date}T00:00:00Z`).getTime() - new Date(`${invoice.issue_date}T00:00:00Z`).getTime()) / 86_400_000),
  );
  return {
    client_id: invoice.client_id,
    project_id: invoice.project_id ?? "",
    title: invoice.title,
    description: invoice.description ?? "",
    issue_date: todayISO(),
    due_date: addDaysISO(span || 14),
    currency: invoice.currency,
    tax_rate: Number(invoice.tax_rate).toFixed(2),
    discount_amount: Number(invoice.discount_amount).toFixed(2),
    notes: invoice.notes ?? "",
    items: items.map((it) => ({ description: it.description, quantity: it.quantity, unit_price: it.unit_price })),
  };
}
