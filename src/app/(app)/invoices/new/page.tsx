import type { Metadata } from "next";
import { PageHeader } from "@/components/shared/page-header";
import { InvoiceForm } from "@/components/invoices/invoice-form";
import { getProfile } from "@/server/auth";
import { listClientOptions } from "@/server/db/clients";
import { listProjectOptions } from "@/server/db/projects";
import { validUuid } from "@/server/db/pagination";
import { addDaysISO, todayISO } from "@/lib/utils";

export const metadata: Metadata = { title: "New invoice" };

export default async function NewInvoicePage({ searchParams }: { searchParams: Promise<{ client?: string; project?: string }> }) {
  const sp = await searchParams;
  const [profile, clients, projects] = await Promise.all([getProfile(), listClientOptions(), listProjectOptions()]);
  return (
    <>
      <PageHeader title="New invoice" description="Totals are calculated and verified on the server when you save." />
      <InvoiceForm
        clients={clients}
        projects={projects}
        defaults={{
          client_id: validUuid(sp.client) ?? "",
          project_id: validUuid(sp.project) ?? "",
          title: "",
          description: "",
          issue_date: todayISO(),
          due_date: addDaysISO(14),
          currency: profile.default_currency,
          tax_rate: Number(profile.default_tax_rate).toFixed(2),
          discount_amount: "",
          notes: profile.payment_instructions ?? "",
          items: [{ description: "", quantity: "1", unit_price: "" }],
        }}
      />
    </>
  );
}
