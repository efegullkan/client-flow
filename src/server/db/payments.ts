import "server-only";
import { requireUser } from "@/server/auth";
import { sanitizeSearch } from "@/lib/utils";
import type { Paginated, Payment } from "@/types/domain";
import { PAGE_SIZE, rangeFor, validDate, validUuid } from "./pagination";

export interface PaymentListParams {
  q?: string;
  status?: string;
  client?: string;
  from?: string;
  to?: string;
  page: number;
}

const STATUSES = ["pending", "succeeded", "failed", "expired", "refunded"];

export async function listPayments(params: PaymentListParams): Promise<Paginated<Payment>> {
  const { supabase } = await requireUser();
  let query = supabase
    .from("payments")
    .select("*, invoices!inner(id, invoice_number, client_id, clients(name))", { count: "exact" });
  const term = params.q ? sanitizeSearch(params.q) : "";
  if (term) query = query.ilike("invoices.invoice_number", `%${term}%`);
  if (params.status && STATUSES.includes(params.status)) query = query.eq("status", params.status);
  const client = validUuid(params.client);
  if (client) query = query.eq("invoices.client_id", client);
  const from = validDate(params.from);
  const to = validDate(params.to);
  if (from) query = query.gte("created_at", `${from}T00:00:00Z`);
  if (to) query = query.lte("created_at", `${to}T23:59:59Z`);
  const [a, b] = rangeFor(params.page);
  const { data, count, error } = await query.order("created_at", { ascending: false }).range(a, b);
  if (error) throw new Error(`payments.list: ${error.message}`);
  return { rows: (data ?? []) as unknown as Payment[], total: count ?? 0, page: params.page, pageSize: PAGE_SIZE };
}

export async function listPaymentsForClient(clientId: string): Promise<Payment[]> {
  const { supabase } = await requireUser();
  const { data, error } = await supabase
    .from("payments")
    .select("*, invoices!inner(id, invoice_number, client_id, clients(name))")
    .eq("invoices.client_id", clientId)
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) throw new Error(`payments.forClient: ${error.message}`);
  return (data ?? []) as unknown as Payment[];
}
