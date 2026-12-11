import Link from "next/link";
import type { Metadata } from "next";
import { AlertCircle, CheckCircle2, Clock, DollarSign, FolderKanban, Plus, Receipt, Users, CreditCard, FileText } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { buttonVariants } from "@/components/ui/button";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { RevenueChart } from "@/components/dashboard/revenue-chart";
import { InvoiceTable } from "@/components/invoices/invoice-table";
import { getProfile } from "@/server/auth";
import { getDashboardStats, getRecentActivity } from "@/server/db/stats";
import { listInvoices } from "@/server/db/invoices";
import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Overview" };

function Stat({ label, value, sub, icon: Icon, tone }: { label: string; value: string; sub?: string; icon: React.ComponentType<{ className?: string }>; tone: string }) {
  return (
    <Card>
      <CardContent className="flex items-start justify-between p-5">
        <div>
          <p className="text-sm text-muted-foreground">{label}</p>
          <p className="mt-1.5 text-2xl font-semibold tracking-tight tabular-nums">{value}</p>
          {sub && <p className="mt-1 text-xs text-muted-foreground">{sub}</p>}
        </div>
        <div className={cn("flex size-9 items-center justify-center rounded-lg", tone)}><Icon className="size-4" /></div>
      </CardContent>
    </Card>
  );
}

const ACTIVITY_ICON = { invoice: FileText, payment: CreditCard, project: FolderKanban } as const;

export default async function DashboardPage() {
  const profile = await getProfile();
  const currency = profile.default_currency;
  const [stats, recent, activity] = await Promise.all([
    getDashboardStats(currency),
    listInvoices({ page: 1, pageSize: 5 }),
    getRecentActivity(),
  ]);
  const isEmpty = stats.client_count === 0 && recent.total === 0;

  return (
    <>
      <PageHeader
        title={`Welcome back${profile.full_name ? `, ${profile.full_name.split(" ")[0]}` : ""}`}
        description="Here is how your business is doing."
        actions={
          <>
            <Link href="/clients/new" className={buttonVariants({ variant: "outline" })}><Users /> Add client</Link>
            <Link href="/projects/new" className={buttonVariants({ variant: "outline" })}><FolderKanban /> Create project</Link>
            <Link href="/invoices/new" className={buttonVariants()}><Plus /> Create invoice</Link>
          </>
        }
      />

      {isEmpty && (
        <Card className="mb-6">
          <EmptyState
            icon={Receipt}
            title="Your workspace is empty"
            description="Add your first client, then create an invoice. Numbers and charts will appear here as you work."
            action={<Link href="/clients/new" className={buttonVariants()}>Add your first client</Link>}
          />
        </Card>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <Stat label="Total revenue" value={formatMoney(stats.total_revenue, currency)} sub="Confirmed Stripe payments" icon={DollarSign} tone="bg-emerald-50 text-emerald-700" />
        <Stat label="Paid invoices" value={String(stats.paid_count)} icon={CheckCircle2} tone="bg-emerald-50 text-emerald-700" />
        <Stat label="Pending invoices" value={String(stats.pending_count)} sub={`${formatMoney(stats.pending_amount, currency)} awaiting payment`} icon={Clock} tone="bg-blue-50 text-blue-700" />
        <Stat label="Overdue invoices" value={String(stats.overdue_count)} sub={`${formatMoney(stats.overdue_amount, currency)} past due`} icon={AlertCircle} tone="bg-red-50 text-red-700" />
        <Stat label="Total clients" value={String(stats.client_count)} icon={Users} tone="bg-violet-50 text-violet-700" />
        <Stat label="Active projects" value={String(stats.active_projects)} sub="Planning or in progress" icon={FolderKanban} tone="bg-amber-50 text-amber-700" />
      </div>
      {stats.other_currency_invoices > 0 && (
        <p className="mt-3 text-xs text-muted-foreground">
          Amounts are shown in {currency}. {stats.other_currency_invoices} invoice{stats.other_currency_invoices === 1 ? " uses" : "s use"} another currency and {stats.other_currency_invoices === 1 ? "is" : "are"} excluded from the totals.
        </p>
      )}

      <div className="mt-6 grid gap-6 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader>
            <CardTitle>Monthly revenue</CardTitle>
            <CardDescription>Last 12 months, {currency}</CardDescription>
          </CardHeader>
          <CardContent><RevenueChart data={stats.monthly} currency={currency} /></CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Recent activity</CardTitle>
            <CardDescription>Latest changes across your workspace</CardDescription>
          </CardHeader>
          <CardContent>
            {activity.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">No activity yet.</p>
            ) : (
              <ul className="grid gap-3">
                {activity.map((a) => {
                  const Icon = ACTIVITY_ICON[a.kind];
                  return (
                    <li key={a.id}>
                      <Link href={a.href} className="flex items-start gap-3 rounded-md p-1.5 hover:bg-muted/50">
                        <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground"><Icon className="size-3.5" /></span>
                        <span className="min-w-0">
                          <span className="block truncate text-sm font-medium">{a.title}</span>
                          <span className="block truncate text-xs text-muted-foreground">{a.detail}</span>
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      <Card className="mt-6 overflow-hidden">
        <CardHeader className="flex-row items-center justify-between">
          <div>
            <CardTitle>Recent invoices</CardTitle>
            <CardDescription className="mt-1">Your five most recent invoices</CardDescription>
          </div>
          <Link href="/invoices" className={buttonVariants({ variant: "ghost", size: "sm" })}>View all</Link>
        </CardHeader>
        <InvoiceTable invoices={recent.rows} />
      </Card>
    </>
  );
}
