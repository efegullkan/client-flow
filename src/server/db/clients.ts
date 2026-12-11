import "server-only";
import { requireUser } from "@/server/auth";
import { sanitizeSearch } from "@/lib/utils";
import type { Client, Paginated } from "@/types/domain";
import { PAGE_SIZE, rangeFor, validDate } from "./pagination";

export interface ClientListParams {
  q?: string;
  sort?: string;
  from?: string;
  to?: string;
  page: number;
}

export async function listClients(params: ClientListParams): Promise<Paginated<Client>> {
  const { supabase } = await requireUser();
  let query = supabase.from("clients").select("*", { count: "exact" });
  const term = params.q ? sanitizeSearch(params.q) : "";
  if (term) query = query.or(`name.ilike.%${term}%,email.ilike.%${term}%,company_name.ilike.%${term}%`);
  const from = validDate(params.from);
  const to = validDate(params.to);
  if (from) query = query.gte("created_at", `${from}T00:00:00Z`);
  if (to) query = query.lte("created_at", `${to}T23:59:59Z`);
  if (params.sort === "name") query = query.order("name", { ascending: true });
  else if (params.sort === "oldest") query = query.order("created_at", { ascending: true });
  else query = query.order("created_at", { ascending: false });
  const [a, b] = rangeFor(params.page);
  const { data, count, error } = await query.range(a, b);
  if (error) throw new Error(`clients.list: ${error.message}`);
  return { rows: (data ?? []) as Client[], total: count ?? 0, page: params.page, pageSize: PAGE_SIZE };
}

export async function getClient(id: string): Promise<Client | null> {
  const { supabase } = await requireUser();
  const { data, error } = await supabase.from("clients").select("*").eq("id", id).maybeSingle();
  if (error) throw new Error(`clients.get: ${error.message}`);
  return (data as Client | null) ?? null;
}

export async function listClientOptions(): Promise<{ id: string; name: string }[]> {
  const { supabase } = await requireUser();
  const { data, error } = await supabase.from("clients").select("id, name").order("name").limit(500);
  if (error) throw new Error(`clients.options: ${error.message}`);
  return (data ?? []) as { id: string; name: string }[];
}
