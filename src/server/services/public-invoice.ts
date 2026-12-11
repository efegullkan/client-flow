import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { effectiveStatus, isPayable, type StoredInvoiceStatus } from "@/lib/invoice-status";
import type { Invoice, InvoiceItem, Profile } from "@/types/domain";
import { buildDocument, type InvoiceDocument } from "./invoice-data";

export const PUBLIC_TOKEN_RE = /^[a-f0-9]{64}$/;

export interface PublicInvoice {
  document: InvoiceDocument;
  payable: boolean;
  /** internal: needed by checkout, never serialised to the client */
  _internal: { invoiceId: string; userId: string; storedStatus: StoredInvoiceStatus; total: string; currency: string };
}

type Row = Invoice & {
  clients: { name: string; company_name: string | null; email: string | null; address: string | null } | null;
  projects: { name: string } | null;
};

/**
 * Looks up ONE invoice by its unguessable token using the service role (RLS is bypassed on purpose,
 * so this module is the only gate). Drafts are never public. Only whitelisted fields are returned.
 */
export async function getPublicInvoice(token: string): Promise<PublicInvoice | null> {
  if (!PUBLIC_TOKEN_RE.test(token)) return null;
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("invoices")
    .select("*, clients(name, company_name, email, address), projects(name)")
    .eq("public_token", token)
    .neq("status", "draft")
    .maybeSingle();
  if (error) throw new Error(`public-invoice: ${error.message}`);
  if (!data) return null;
  const inv = data as unknown as Row;

  const [{ data: items }, { data: profile }] = await Promise.all([
    admin.from("invoice_items").select("description, quantity, unit_price, total, position").eq("invoice_id", inv.id).order("position"),
    admin
      .from("profiles")
      .select("company_name, full_name, company_address, email, phone, company_logo, payment_instructions")
      .eq("id", inv.user_id)
      .maybeSingle(),
  ]);
  if (!profile || !inv.clients) return null;

  const document = buildDocument({
    invoice: inv,
    effectiveStatus: effectiveStatus(inv.status, inv.due_date),
    profile: profile as Pick<Profile, "company_name" | "full_name" | "company_address" | "email" | "phone" | "company_logo" | "payment_instructions">,
    client: inv.clients,
    projectName: inv.projects?.name ?? null,
    items: (items ?? []) as Pick<InvoiceItem, "description" | "quantity" | "unit_price" | "total">[],
  });
  return {
    document,
    payable: isPayable(inv.status, inv.total),
    _internal: { invoiceId: inv.id, userId: inv.user_id, storedStatus: inv.status, total: inv.total, currency: inv.currency },
  };
}
