import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { PageHeader } from "@/components/shared/page-header";
import { InvoiceStatusBadge, PaymentStatusBadge } from "@/components/shared/status-badge";
import { InvoiceActions } from "@/components/invoices/invoice-actions";
import { getInvoice, getInvoiceItems, listPaymentsForInvoice } from "@/server/db/invoices";
import { validUuid } from "@/server/db/pagination";
import { effectiveStatus } from "@/lib/invoice-status";
import { formatMoney } from "@/lib/money";
import { formatDate } from "@/lib/utils";

export const metadata: Metadata = { title: "Invoice" };

export default async function InvoiceDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!validUuid(id)) notFound();
  const invoice = await getInvoice(id);
  if (!invoice) notFound();
  const [items, payments] = await Promise.all([getInvoiceItems(id), listPaymentsForInvoice(id)]);
  const status = effectiveStatus(invoice.status, invoice.due_date);
  const money = (v: string) => formatMoney(v, invoice.currency);

  return (
    <>
      <PageHeader
        title={invoice.invoice_number}
        description={invoice.title}
        actions={<InvoiceActions variant="bar" id={invoice.id} number={invoice.invoice_number} status={invoice.status} token={invoice.public_token} redirectAfterDelete="/invoices" />}
      />
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="grid gap-6 lg:col-span-2">
          <Card className="overflow-hidden">
            <CardHeader><CardTitle>Line items</CardTitle></CardHeader>
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead>Description</TableHead><TableHead className="text-right">Qty</TableHead><TableHead className="text-right">Unit price</TableHead><TableHead className="text-right">Amount</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((it) => (
                  <TableRow key={it.id}>
                    <TableCell>{it.description}</TableCell>
                    <TableCell className="text-right tabular-nums">{Number(it.quantity)}</TableCell>
                    <TableCell className="text-right tabular-nums">{money(it.unit_price)}</TableCell>
                    <TableCell className="text-right font-medium tabular-nums">{money(it.total)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <dl className="ml-auto grid w-full gap-1.5 p-5 text-sm sm:w-72">
              <div className="flex justify-between"><dt className="text-muted-foreground">Subtotal</dt><dd className="tabular-nums">{money(invoice.subtotal)}</dd></div>
              {Number(invoice.discount_amount) > 0 && <div className="flex justify-between"><dt className="text-muted-foreground">Discount</dt><dd className="tabular-nums">−{money(invoice.discount_amount)}</dd></div>}
              <div className="flex justify-between"><dt className="text-muted-foreground">Tax ({Number(invoice.tax_rate)}%)</dt><dd className="tabular-nums">{money(invoice.tax_amount)}</dd></div>
              <div className="mt-1 flex justify-between border-t pt-2 text-base font-semibold"><dt>Total</dt><dd className="tabular-nums">{money(invoice.total)}</dd></div>
            </dl>
          </Card>

          <Card className="overflow-hidden">
            <CardHeader><CardTitle>Payment history</CardTitle></CardHeader>
            {payments.length === 0 ? (
              <p className="px-5 pb-6 text-sm text-muted-foreground">
                {invoice.status === "draft" ? "Payments appear here once the invoice is sent and the client pays." : "No payment attempts yet."}
              </p>
            ) : (
              <Table>
                <TableHeader><TableRow className="hover:bg-transparent"><TableHead>Date</TableHead><TableHead className="text-right">Amount</TableHead><TableHead>Status</TableHead><TableHead className="hidden sm:table-cell">Stripe session</TableHead></TableRow></TableHeader>
                <TableBody>
                  {payments.map((p) => (
                    <TableRow key={p.id}>
                      <TableCell>{formatDate(p.paid_at ?? p.created_at)}</TableCell>
                      <TableCell className="text-right tabular-nums">{formatMoney(p.amount, p.currency)}</TableCell>
                      <TableCell><PaymentStatusBadge status={p.status} /></TableCell>
                      <TableCell className="hidden font-mono text-xs text-muted-foreground sm:table-cell">{p.stripe_checkout_session_id ? `${p.stripe_checkout_session_id.slice(0, 18)}…` : "—"}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </Card>
        </div>

        <div className="grid h-fit gap-6">
          <Card>
            <CardHeader><CardTitle>Summary</CardTitle></CardHeader>
            <CardContent>
              <dl className="grid gap-4 text-sm">
                <div><dt className="text-xs font-medium text-muted-foreground uppercase">Status</dt><dd className="mt-1"><InvoiceStatusBadge status={status} /></dd></div>
                <div><dt className="text-xs font-medium text-muted-foreground uppercase">Client</dt><dd className="mt-1">{invoice.clients ? <Link href={`/clients/${invoice.clients.id}`} className="text-primary hover:underline">{invoice.clients.name}</Link> : "—"}</dd></div>
                <div><dt className="text-xs font-medium text-muted-foreground uppercase">Project</dt><dd className="mt-1">{invoice.projects ? <Link href={`/projects/${invoice.projects.id}`} className="text-primary hover:underline">{invoice.projects.name}</Link> : "—"}</dd></div>
                <div className="grid grid-cols-2 gap-4">
                  <div><dt className="text-xs font-medium text-muted-foreground uppercase">Issued</dt><dd className="mt-1">{formatDate(invoice.issue_date)}</dd></div>
                  <div><dt className="text-xs font-medium text-muted-foreground uppercase">Due</dt><dd className="mt-1">{formatDate(invoice.due_date)}</dd></div>
                </div>
                <div><dt className="text-xs font-medium text-muted-foreground uppercase">Currency</dt><dd className="mt-1">{invoice.currency}</dd></div>
                {invoice.description && <div><dt className="text-xs font-medium text-muted-foreground uppercase">Description</dt><dd className="mt-1 whitespace-pre-line">{invoice.description}</dd></div>}
                {invoice.notes && <div><dt className="text-xs font-medium text-muted-foreground uppercase">Notes</dt><dd className="mt-1 whitespace-pre-line">{invoice.notes}</dd></div>}
              </dl>
            </CardContent>
          </Card>
          {invoice.status === "paid" && <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">Paid — confirmed by Stripe. This invoice is locked.</p>}
        </div>
      </div>
    </>
  );
}
