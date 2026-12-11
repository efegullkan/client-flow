import "server-only";
import { requireUser } from "@/server/auth";
import type { Currency } from "@/lib/money";
import { formatDate } from "@/lib/utils";
import { formatMoney } from "@/lib/money";

export interface DashboardStats {
  total_revenue: number;
  paid_count: number;
  pending_count: number;
  pending_amount: number;
  overdue_count: number;
  overdue_amount: number;
  client_count: number;
  active_projects: number;
  other_currency_invoices: number;
  monthly: { month: string; revenue: number }[];
}

export async function getDashboardStats(currency: Currency): Promise<DashboardStats> {
  const { supabase } = await requireUser();
  const { data, error } = await supabase.rpc("dashboard_stats", { p_currency: currency });
  if (error || !data) throw new Error(`stats: ${error?.message ?? "no data"}`);
  const raw = data as Record<string, unknown>;
  const monthlyRaw = (raw.monthly as { month: string; revenue: number | string }[]) ?? [];
  // Fill missing months with zero so the chart always shows a continuous 12-month range.
  const now = new Date();
  const monthly: { month: string; revenue: number }[] = [];
  for (let i = 11; i >= 0; i--) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
    const key = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
    const hit = monthlyRaw.find((m) => m.month === key);
    monthly.push({ month: key, revenue: Number(hit?.revenue ?? 0) });
  }
  const n = (k: string) => Number(raw[k] ?? 0);
  return {
    total_revenue: n("total_revenue"),
    paid_count: n("paid_count"),
    pending_count: n("pending_count"),
    pending_amount: n("pending_amount"),
    overdue_count: n("overdue_count"),
    overdue_amount: n("overdue_amount"),
    client_count: n("client_count"),
    active_projects: n("active_projects"),
    other_currency_invoices: n("other_currency_invoices"),
    monthly,
  };
}

export interface ActivityItem {
  id: string;
  kind: "invoice" | "payment" | "project";
  title: string;
  detail: string;
  href: string;
  at: string;
}

export async function getRecentActivity(): Promise<ActivityItem[]> {
  const { supabase } = await requireUser();
  const [inv, pay, proj] = await Promise.all([
    supabase.from("invoices").select("id, invoice_number, title, status, updated_at, clients(name)").order("updated_at", { ascending: false }).limit(5),
    supabase.from("payments").select("id, invoice_id, amount, currency, status, updated_at, invoices(invoice_number)").order("updated_at", { ascending: false }).limit(5),
    supabase.from("projects").select("id, name, status, updated_at, clients(name)").order("updated_at", { ascending: false }).limit(5),
  ]);
  const items: ActivityItem[] = [];
  for (const i of (inv.data ?? []) as unknown as { id: string; invoice_number: string; title: string; status: string; updated_at: string; clients: { name: string } | null }[]) {
    items.push({ id: `i-${i.id}`, kind: "invoice", title: `${i.invoice_number} · ${i.title}`, detail: `${i.clients?.name ?? "Client"} · ${i.status}`, href: `/invoices/${i.id}`, at: i.updated_at });
  }
  for (const p of (pay.data ?? []) as unknown as { id: string; invoice_id: string; amount: string; currency: string; status: string; updated_at: string; invoices: { invoice_number: string } | null }[]) {
    items.push({ id: `p-${p.id}`, kind: "payment", title: `Payment ${p.status} · ${p.invoices?.invoice_number ?? ""}`, detail: formatMoney(p.amount, p.currency), href: `/invoices/${p.invoice_id}`, at: p.updated_at });
  }
  for (const p of (proj.data ?? []) as unknown as { id: string; name: string; status: string; updated_at: string; clients: { name: string } | null }[]) {
    items.push({ id: `pr-${p.id}`, kind: "project", title: p.name, detail: `${p.clients?.name ?? "Client"} · ${p.status.replace("_", " ")}`, href: `/projects/${p.id}`, at: p.updated_at });
  }
  return items.sort((a, b) => b.at.localeCompare(a.at)).slice(0, 8).map((x) => ({ ...x, detail: `${x.detail} · ${formatDate(x.at)}` }));
}
