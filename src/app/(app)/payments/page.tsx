import Link from "next/link";
import type { Metadata } from "next";
import { CreditCard } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { FilterBar } from "@/components/shared/filter-bar";
import { Pagination } from "@/components/shared/pagination";
import { PaymentStatusBadge, PAYMENT_STATUS_LABELS } from "@/components/shared/status-badge";
import { listPayments } from "@/server/db/payments";
import { listClientOptions } from "@/server/db/clients";
import { parsePage, str } from "@/server/db/pagination";
import { formatMoney } from "@/lib/money";
import { formatDate } from "@/lib/utils";

export const metadata: Metadata = { title: "Payments" };

export default async function PaymentsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const params = { q: str(sp.q), status: str(sp.status), client: str(sp.client), from: str(sp.from), to: str(sp.to), page: parsePage(sp.page) };
  const [result, clients] = await Promise.all([listPayments(params), listClientOptions()]);
  const filtered = !!(params.q || params.status || params.client || params.from || params.to);
  return (
    <>
      <PageHeader title="Payments" description="Stripe payments recorded for your invoices. Only verified webhooks mark payments as succeeded." />
      <Card className="overflow-hidden">
        <FilterBar
          placeholder="Search by invoice number…"
          filters={[
            { key: "status", label: "All statuses", options: Object.entries(PAYMENT_STATUS_LABELS).map(([value, label]) => ({ value, label })) },
            { key: "client", label: "All clients", options: clients.map((c) => ({ value: c.id, label: c.name })) },
          ]}
          dateRange={{ fromKey: "from", toKey: "to" }}
        />
        {result.rows.length === 0 ? (
          <EmptyState
            icon={CreditCard}
            title={filtered ? "No payments match your filters" : "No payments yet"}
            description={filtered ? "Try changing or clearing the filters." : "When a client pays an invoice through its public link, the payment will appear here."}
          />
        ) : (
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>Invoice</TableHead>
                <TableHead className="hidden sm:table-cell">Client</TableHead>
                <TableHead>Date</TableHead>
                <TableHead className="text-right">Amount</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {result.rows.map((p) => (
                <TableRow key={p.id}>
                  <TableCell><Link href={`/invoices/${p.invoice_id}`} className="font-medium hover:text-primary hover:underline">{p.invoices?.invoice_number ?? "—"}</Link></TableCell>
                  <TableCell className="hidden text-muted-foreground sm:table-cell">{p.invoices?.clients?.name ?? "—"}</TableCell>
                  <TableCell className="whitespace-nowrap text-muted-foreground">{formatDate(p.paid_at ?? p.created_at)}</TableCell>
                  <TableCell className="text-right font-medium tabular-nums">{formatMoney(p.amount, p.currency)}</TableCell>
                  <TableCell><PaymentStatusBadge status={p.status} /></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
        <Pagination page={result.page} pageSize={result.pageSize} total={result.total} basePath="/payments" params={{ q: params.q, status: params.status, client: params.client, from: params.from, to: params.to }} />
      </Card>
    </>
  );
}
