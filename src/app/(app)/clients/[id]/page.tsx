import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Building2, Mail, MapPin, Phone, Plus } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { buttonVariants } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { PageHeader } from "@/components/shared/page-header";
import { ProjectStatusBadge, PaymentStatusBadge } from "@/components/shared/status-badge";
import { InvoiceTable } from "@/components/invoices/invoice-table";
import { ClientActions } from "@/components/clients/client-actions";
import { getClient } from "@/server/db/clients";
import { listProjectsForClient } from "@/server/db/projects";
import { listInvoicesForClient } from "@/server/db/invoices";
import { listPaymentsForClient } from "@/server/db/payments";
import { validUuid } from "@/server/db/pagination";
import { formatMoney } from "@/lib/money";
import { formatDate } from "@/lib/utils";

export const metadata: Metadata = { title: "Client" };

export default async function ClientDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!validUuid(id)) notFound();
  const client = await getClient(id);
  if (!client) notFound();
  const [projects, invoices, payments] = await Promise.all([listProjectsForClient(id), listInvoicesForClient(id), listPaymentsForClient(id)]);

  return (
    <>
      <PageHeader title={client.name} description={client.company_name ?? undefined} actions={<ClientActions id={id} name={client.name} hasRecords={projects.length + invoices.length > 0} />} />
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="h-fit">
          <CardHeader><CardTitle>Contact</CardTitle></CardHeader>
          <CardContent className="grid gap-3 text-sm">
            <p className="flex items-center gap-2"><Mail className="size-4 text-muted-foreground" />{client.email ?? <span className="text-muted-foreground">No email</span>}</p>
            <p className="flex items-center gap-2"><Phone className="size-4 text-muted-foreground" />{client.phone ?? <span className="text-muted-foreground">No phone</span>}</p>
            <p className="flex items-start gap-2"><MapPin className="mt-0.5 size-4 shrink-0 text-muted-foreground" /><span className="whitespace-pre-line">{client.address ?? <span className="text-muted-foreground">No address</span>}</span></p>
            {client.company_name && <p className="flex items-center gap-2"><Building2 className="size-4 text-muted-foreground" />{client.company_name}</p>}
            {client.notes && (
              <div className="mt-2 border-t pt-3">
                <p className="mb-1 text-xs font-medium text-muted-foreground uppercase">Notes</p>
                <p className="whitespace-pre-line">{client.notes}</p>
              </div>
            )}
          </CardContent>
        </Card>

        <div className="grid gap-6 lg:col-span-2">
          <Card className="overflow-hidden">
            <CardHeader className="flex-row items-center justify-between">
              <CardTitle>Projects ({projects.length})</CardTitle>
              <Link href="/projects/new" className={buttonVariants({ variant: "outline", size: "sm" })}><Plus /> New project</Link>
            </CardHeader>
            {projects.length === 0 ? <p className="px-5 pb-6 text-sm text-muted-foreground">No projects for this client yet.</p> : (
              <Table>
                <TableBody>
                  {projects.map((p) => (
                    <TableRow key={p.id}>
                      <TableCell><Link href={`/projects/${p.id}`} className="font-medium hover:text-primary hover:underline">{p.name}</Link></TableCell>
                      <TableCell className="text-muted-foreground">{p.due_date ? `Due ${formatDate(p.due_date)}` : "No due date"}</TableCell>
                      <TableCell className="text-right"><ProjectStatusBadge status={p.status} /></TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </Card>

          <Card className="overflow-hidden">
            <CardHeader className="flex-row items-center justify-between">
              <CardTitle>Invoices ({invoices.length})</CardTitle>
              <Link href="/invoices/new" className={buttonVariants({ variant: "outline", size: "sm" })}><Plus /> New invoice</Link>
            </CardHeader>
            <InvoiceTable invoices={invoices} showClient={false} emptyTitle="No invoices for this client" emptyText="Create an invoice for this client to see it here." />
          </Card>

          <Card className="overflow-hidden">
            <CardHeader><CardTitle>Payment history ({payments.length})</CardTitle></CardHeader>
            {payments.length === 0 ? <p className="px-5 pb-6 text-sm text-muted-foreground">No payments recorded yet.</p> : (
              <Table>
                <TableHeader><TableRow className="hover:bg-transparent"><TableHead>Invoice</TableHead><TableHead>Date</TableHead><TableHead className="text-right">Amount</TableHead><TableHead>Status</TableHead></TableRow></TableHeader>
                <TableBody>
                  {payments.map((p) => (
                    <TableRow key={p.id}>
                      <TableCell><Link href={`/invoices/${p.invoice_id}`} className="font-medium hover:underline">{p.invoices?.invoice_number}</Link></TableCell>
                      <TableCell className="text-muted-foreground">{formatDate(p.paid_at ?? p.created_at)}</TableCell>
                      <TableCell className="text-right tabular-nums">{formatMoney(p.amount, p.currency)}</TableCell>
                      <TableCell><PaymentStatusBadge status={p.status} /></TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}
