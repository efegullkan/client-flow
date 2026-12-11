import "server-only";
import { requireUser } from "@/server/auth";
import { sanitizeSearch, todayISO } from "@/lib/utils";
import type { Invoice, InvoiceItem, Paginated, Payment } from "@/types/domain";
import { PAGE_SIZE, rangeFor, validDate, validUuid } from "./pagination";

export interface InvoiceListParams {
  q?: string;
  status?: string;
  client?: string;
  project?: string;
  from?: string;
  to?: string;
  page: number;
  pageSize?: number;
}

const SELECT = "*, clients(id, name, email), projects(id, name)";

export async function listInvoices(params: InvoiceListParams): Promise<Paginated<Invoice>> {
  const { supabase } = await requireUser();
  const pageSize = params.pageSize ?? PAGE_SIZE;
  let query = supabase.from("invoices").select(SELECT, { count: "exact" });
  const term = params.q ? sanitizeSearch(params.q) : "";
  if (term) query = query.or(`invoice_number.ilike.%${term}%,title.ilike.%${term}%`);
  const today = todayISO();
  switch (params.status) {
    case "draft":
    case "paid":
    case "cancelled":
      query = query.eq("status", params.status);
      break;
    case "sent":
      query = query.eq("status", "sent").gte("due_date", today);
      break;
    case "overdue":
      query = query.in("status", ["sent", "overdue"]).lt("due_date", today);
      break;
  }
  const client = validUuid(params.client);
  if (client) query = query.eq("client_id", client);
  const project = validUuid(params.project);
  if (project) query = query.eq("project_id", project);
  const from = validDate(params.from);
  const to = validDate(params.to);
  if (from) query = query.gte("issue_date", from);
  if (to) query = query.lte("issue_date", to);
  const [a, b] = rangeFor(params.page, pageSize);
  const { data, count, error } = await query.order("created_at", { ascending: false }).range(a, b);
  if (error) throw new Error(`invoices.list: ${error.message}`);
  return { rows: (data ?? []) as Invoice[], total: count ?? 0, page: params.page, pageSize };
}

export async function getInvoice(id: string): Promise<Invoice | null> {
  const { supabase } = await requireUser();
  const { data, error } = await supabase.from("invoices").select(SELECT).eq("id", id).maybeSingle();
  if (error) throw new Error(`invoices.get: ${error.message}`);
  return (data as Invoice | null) ?? null;
}

export async function getInvoiceItems(invoiceId: string): Promise<InvoiceItem[]> {
  const { supabase } = await requireUser();
  const { data, error } = await supabase.from("invoice_items").select("*").eq("invoice_id", invoiceId).order("position");
  if (error) throw new Error(`invoices.items: ${error.message}`);
  return (data ?? []) as InvoiceItem[];
}

export async function listPaymentsForInvoice(invoiceId: string): Promise<Payment[]> {
  const { supabase } = await requireUser();
  const { data, error } = await supabase.from("payments").select("*").eq("invoice_id", invoiceId).order("created_at", { ascending: false });
  if (error) throw new Error(`invoices.payments: ${error.message}`);
  return (data ?? []) as Payment[];
}

export async function listInvoicesForClient(clientId: string): Promise<Invoice[]> {
  const { supabase } = await requireUser();
  const { data, error } = await supabase.from("invoices").select(SELECT).eq("client_id", clientId).order("created_at", { ascending: false }).limit(100);
  if (error) throw new Error(`invoices.forClient: ${error.message}`);
  return (data ?? []) as Invoice[];
}

export async function listInvoicesForProject(projectId: string): Promise<Invoice[]> {
  const { supabase } = await requireUser();
  const { data, error } = await supabase.from("invoices").select(SELECT).eq("project_id", projectId).order("created_at", { ascending: false }).limit(100);
  if (error) throw new Error(`invoices.forProject: ${error.message}`);
  return (data ?? []) as Invoice[];
}
