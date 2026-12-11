import "server-only";
import { requireUser } from "@/server/auth";
import { sanitizeSearch } from "@/lib/utils";
import type { Paginated, Project } from "@/types/domain";
import { PAGE_SIZE, rangeFor, validDate, validUuid } from "./pagination";

export interface ProjectListParams {
  q?: string;
  status?: string;
  client?: string;
  from?: string;
  to?: string;
  page: number;
}

const STATUSES = ["planning", "in_progress", "on_hold", "completed", "cancelled"];

export async function listProjects(params: ProjectListParams): Promise<Paginated<Project>> {
  const { supabase } = await requireUser();
  let query = supabase.from("projects").select("*, clients(id, name)", { count: "exact" });
  const term = params.q ? sanitizeSearch(params.q) : "";
  if (term) query = query.or(`name.ilike.%${term}%,description.ilike.%${term}%`);
  if (params.status && STATUSES.includes(params.status)) query = query.eq("status", params.status);
  const client = validUuid(params.client);
  if (client) query = query.eq("client_id", client);
  const from = validDate(params.from);
  const to = validDate(params.to);
  if (from) query = query.gte("due_date", from);
  if (to) query = query.lte("due_date", to);
  const [a, b] = rangeFor(params.page);
  const { data, count, error } = await query.order("created_at", { ascending: false }).range(a, b);
  if (error) throw new Error(`projects.list: ${error.message}`);
  return { rows: (data ?? []) as Project[], total: count ?? 0, page: params.page, pageSize: PAGE_SIZE };
}

export async function getProject(id: string): Promise<Project | null> {
  const { supabase } = await requireUser();
  const { data, error } = await supabase.from("projects").select("*, clients(id, name)").eq("id", id).maybeSingle();
  if (error) throw new Error(`projects.get: ${error.message}`);
  return (data as Project | null) ?? null;
}

export async function listProjectsForClient(clientId: string): Promise<Project[]> {
  const { supabase } = await requireUser();
  const { data, error } = await supabase.from("projects").select("*").eq("client_id", clientId).order("created_at", { ascending: false }).limit(100);
  if (error) throw new Error(`projects.forClient: ${error.message}`);
  return (data ?? []) as Project[];
}

export async function listProjectOptions(): Promise<{ id: string; name: string; client_id: string }[]> {
  const { supabase } = await requireUser();
  const { data, error } = await supabase.from("projects").select("id, name, client_id").neq("status", "cancelled").order("name").limit(500);
  if (error) throw new Error(`projects.options: ${error.message}`);
  return (data ?? []) as { id: string; name: string; client_id: string }[];
}
