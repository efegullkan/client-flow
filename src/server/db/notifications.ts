import "server-only";
import { requireUser } from "@/server/auth";
import { formatMoney } from "@/lib/money";
import { formatDate, todayISO } from "@/lib/utils";
import type { NotificationItem } from "@/components/layout/app-shell";

/** Overdue invoices and recent successful payments, derived from real data. */
export async function getNotifications(): Promise<NotificationItem[]> {
  const { supabase } = await requireUser();
  const since = new Date(Date.now() - 7 * 86_400_000).toISOString();
  const [overdue, paid] = await Promise.all([
    supabase
      .from("invoices")
      .select("id, invoice_number, total, currency, due_date, clients(name)")
      .in("status", ["sent", "overdue"])
      .lt("due_date", todayISO())
      .order("due_date", { ascending: true })
      .limit(4),
    supabase
      .from("payments")
      .select("id, amount, currency, paid_at, invoice_id, invoices(invoice_number, clients(name))")
      .eq("status", "succeeded")
      .gte("paid_at", since)
      .order("paid_at", { ascending: false })
      .limit(4),
  ]);
  const items: NotificationItem[] = [];
  for (const r of (overdue.data ?? []) as unknown as { id: string; invoice_number: string; total: string; currency: string; due_date: string; clients: { name: string } | null }[]) {
    items.push({
      id: `o-${r.id}`,
      title: `${r.invoice_number} is overdue`,
      detail: `${r.clients?.name ?? "Client"} · ${formatMoney(r.total, r.currency)} · due ${formatDate(r.due_date)}`,
      href: `/invoices/${r.id}`,
      tone: "danger",
    });
  }
  for (const p of (paid.data ?? []) as unknown as { id: string; amount: string; currency: string; paid_at: string; invoice_id: string; invoices: { invoice_number: string; clients: { name: string } | null } | null }[]) {
    items.push({
      id: `p-${p.id}`,
      title: `Payment received: ${formatMoney(p.amount, p.currency)}`,
      detail: `${p.invoices?.invoice_number ?? "Invoice"} · ${p.invoices?.clients?.name ?? "Client"} · ${formatDate(p.paid_at)}`,
      href: `/invoices/${p.invoice_id}`,
      tone: "success",
    });
  }
  return items;
}
