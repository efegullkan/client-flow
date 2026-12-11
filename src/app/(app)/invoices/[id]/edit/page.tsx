import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { PageHeader } from "@/components/shared/page-header";
import { InvoiceForm } from "@/components/invoices/invoice-form";
import { getInvoice, getInvoiceItems } from "@/server/db/invoices";
import { listClientOptions } from "@/server/db/clients";
import { listProjectOptions } from "@/server/db/projects";
import { validUuid } from "@/server/db/pagination";

export const metadata: Metadata = { title: "Edit invoice" };

export default async function EditInvoicePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!validUuid(id)) notFound();
  const invoice = await getInvoice(id);
  if (!invoice) notFound();
  if (invoice.status !== "draft") redirect(`/invoices/${id}`); // only drafts are editable
  const [items, clients, projects] = await Promise.all([getInvoiceItems(id), listClientOptions(), listProjectOptions()]);
  return (
    <>
      <PageHeader title={`Edit ${invoice.invoice_number}`} />
      <InvoiceForm
        invoiceId={id}
        clients={clients}
        projects={projects}
        defaults={{
          client_id: invoice.client_id,
          project_id: invoice.project_id ?? "",
          title: invoice.title,
          description: invoice.description ?? "",
          issue_date: invoice.issue_date,
          due_date: invoice.due_date,
          currency: invoice.currency,
          tax_rate: Number(invoice.tax_rate).toFixed(2),
          discount_amount: Number(invoice.discount_amount) > 0 ? invoice.discount_amount : "",
          notes: invoice.notes ?? "",
          items: items.map((i) => ({ description: i.description, quantity: String(Number(i.quantity)), unit_price: i.unit_price })),
        }}
      />
    </>
  );
}
