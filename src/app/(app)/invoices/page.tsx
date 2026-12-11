import Link from "next/link";
import type { Metadata } from "next";
import { Plus } from "lucide-react";
import { Card } from "@/components/ui/card";
import { buttonVariants } from "@/components/ui/button";
import { PageHeader } from "@/components/shared/page-header";
import { FilterBar } from "@/components/shared/filter-bar";
import { Pagination } from "@/components/shared/pagination";
import { InvoiceTable } from "@/components/invoices/invoice-table";
import { listInvoices } from "@/server/db/invoices";
import { listClientOptions } from "@/server/db/clients";
import { parsePage, str } from "@/server/db/pagination";

export const metadata: Metadata = { title: "Invoices" };

const STATUS_OPTIONS = [
  { value: "draft", label: "Draft" },
  { value: "sent", label: "Sent" },
  { value: "paid", label: "Paid" },
  { value: "overdue", label: "Overdue" },
  { value: "cancelled", label: "Cancelled" },
];

export default async function InvoicesPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const params = { q: str(sp.q), status: str(sp.status), client: str(sp.client), from: str(sp.from), to: str(sp.to), page: parsePage(sp.page) };
  const [result, clients] = await Promise.all([listInvoices(params), listClientOptions()]);
  const filtered = !!(params.q || params.status || params.client || params.from || params.to);
  return (
    <>
      <PageHeader title="Invoices" description="Create, send and track invoices." actions={<Link href="/invoices/new" className={buttonVariants()}><Plus /> Create invoice</Link>} />
      <Card className="overflow-hidden">
        <FilterBar
          placeholder="Search by number or title…"
          filters={[
            { key: "status", label: "All statuses", options: STATUS_OPTIONS },
            { key: "client", label: "All clients", options: clients.map((c) => ({ value: c.id, label: c.name })) },
          ]}
          dateRange={{ fromKey: "from", toKey: "to" }}
        />
        <InvoiceTable
          invoices={result.rows}
          emptyTitle={filtered ? "No invoices match your filters" : "No invoices yet"}
          emptyText={filtered ? "Try changing or clearing the filters. The date range filters by issue date." : "Create your first invoice to start getting paid."}
        />
        <Pagination page={result.page} pageSize={result.pageSize} total={result.total} basePath="/invoices" params={{ q: params.q, status: params.status, client: params.client, from: params.from, to: params.to }} />
      </Card>
    </>
  );
}
