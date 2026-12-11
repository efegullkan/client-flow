import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CheckCircle2, Download, Info, Receipt, XCircle } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { InvoiceStatusBadge } from "@/components/shared/status-badge";
import { PayButton } from "@/components/invoices/pay-button";
import { AutoRefresh } from "@/components/invoices/auto-refresh";
import { getPublicInvoice } from "@/server/services/public-invoice";
import { formatMoney } from "@/lib/money";
import { formatDate, cn } from "@/lib/utils";
import type { InvoiceStatus } from "@/lib/invoice-status";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Invoice", robots: { index: false, follow: false } };

export default async function PublicInvoicePage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ checkout?: string }>;
}) {
  const { token } = await params;
  const { checkout } = await searchParams;
  const invoice = await getPublicInvoice(token);
  if (!invoice) notFound();
  const { document: doc, payable } = invoice;
  const inv = doc.invoice;
  const money = (v: string) => formatMoney(v, inv.currency);
  const status = inv.status as InvoiceStatus;
  // The success redirect is informational only. Only a verified webhook marks an invoice paid.
  const awaitingConfirmation = checkout === "success" && status !== "paid";

  return (
    <div className="min-h-screen bg-muted/40 px-4 py-8 sm:py-12">
      {awaitingConfirmation && <AutoRefresh />}
      <div className="mx-auto max-w-3xl">
        <div className="mb-5 flex items-center justify-between text-sm text-muted-foreground">
          <span className="flex items-center gap-2 font-medium text-foreground">
            <span className="flex size-6 items-center justify-center rounded-md bg-primary text-primary-foreground"><Receipt className="size-3.5" /></span>
            Secure invoice
          </span>
          <a href={`/invoice/${token}/pdf`} className={buttonVariants({ variant: "outline", size: "sm" })}><Download /> Download PDF</a>
        </div>

        {status === "paid" && (
          <div className="mb-4 flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
            <CheckCircle2 className="size-4" /> This invoice has been paid. Thank you!
          </div>
        )}
        {awaitingConfirmation && (
          <div className="mb-4 flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-800">
            <Info className="size-4" /> Thanks! We are waiting for Stripe to confirm your payment. This page will update automatically.
          </div>
        )}
        {checkout === "cancelled" && status !== "paid" && (
          <div className="mb-4 flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
            <XCircle className="size-4" /> Payment was cancelled. You can try again below.
          </div>
        )}
        {status === "cancelled" && (
          <div className="mb-4 flex items-center gap-2 rounded-lg border bg-card px-4 py-3 text-sm text-muted-foreground">
            <XCircle className="size-4" /> This invoice has been cancelled and can no longer be paid.
          </div>
        )}

        <article className="rounded-xl border bg-card shadow-sm">
          <header className="flex flex-col gap-5 border-b p-6 sm:flex-row sm:justify-between sm:p-8">
            <div>
              {doc.business.logoUrl && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={doc.business.logoUrl} alt={`${doc.business.name} logo`} className="mb-3 h-12 max-w-40 object-contain" />
              )}
              <h1 className="text-lg font-semibold">{doc.business.name}</h1>
              <div className="mt-1 text-sm whitespace-pre-line text-muted-foreground">
                {[doc.business.address, doc.business.email, doc.business.phone].filter(Boolean).join("\n")}
              </div>
            </div>
            <div className="sm:text-right">
              <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">Invoice</p>
              <p className="text-xl font-semibold">{inv.number}</p>
              <div className="mt-2"><InvoiceStatusBadge status={status} /></div>
            </div>
          </header>

          <section className="grid gap-6 border-b p-6 sm:grid-cols-3 sm:p-8">
            <div>
              <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">Billed to</p>
              <p className="mt-1 text-sm font-medium">{doc.client.name}</p>
              {doc.client.company && <p className="text-sm">{doc.client.company}</p>}
              {doc.client.address && <p className="text-sm whitespace-pre-line text-muted-foreground">{doc.client.address}</p>}
            </div>
            <div>
              <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">Dates</p>
              <p className="mt-1 text-sm">Issued {formatDate(inv.issueDate)}</p>
              <p className={cn("text-sm", status === "overdue" && "font-medium text-red-700")}>Due {formatDate(inv.dueDate)}</p>
            </div>
            <div>
              <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">For</p>
              <p className="mt-1 text-sm font-medium">{inv.title}</p>
              {doc.project && <p className="text-sm text-muted-foreground">Project: {doc.project}</p>}
            </div>
          </section>

          <section className="p-6 sm:p-8">
            {inv.description && <p className="mb-5 text-sm whitespace-pre-line text-muted-foreground">{inv.description}</p>}
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-xs tracking-wide text-muted-foreground uppercase">
                    <th className="pb-2 font-medium">Description</th>
                    <th className="pb-2 text-right font-medium">Qty</th>
                    <th className="pb-2 text-right font-medium">Unit price</th>
                    <th className="pb-2 text-right font-medium">Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {doc.items.map((it, i) => (
                    <tr key={i} className="border-b last:border-0">
                      <td className="py-3 pr-3">{it.description}</td>
                      <td className="py-3 text-right tabular-nums">{Number(it.quantity)}</td>
                      <td className="py-3 text-right whitespace-nowrap tabular-nums">{money(it.unitPrice)}</td>
                      <td className="py-3 text-right font-medium whitespace-nowrap tabular-nums">{money(it.total)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <dl className="mt-5 ml-auto grid w-full gap-1.5 text-sm sm:w-72">
              <div className="flex justify-between"><dt className="text-muted-foreground">Subtotal</dt><dd className="tabular-nums">{money(inv.subtotal)}</dd></div>
              {Number(inv.discountAmount) > 0 && <div className="flex justify-between"><dt className="text-muted-foreground">Discount</dt><dd className="tabular-nums">−{money(inv.discountAmount)}</dd></div>}
              <div className="flex justify-between"><dt className="text-muted-foreground">Tax ({Number(inv.taxRate)}%)</dt><dd className="tabular-nums">{money(inv.taxAmount)}</dd></div>
              <div className="mt-1 flex justify-between border-t pt-2 text-lg font-semibold"><dt>Total due</dt><dd className="tabular-nums">{money(inv.total)}</dd></div>
            </dl>
          </section>

          {(doc.business.paymentInstructions || inv.notes) && (
            <section className="grid gap-4 border-t bg-muted/30 p-6 text-sm sm:p-8">
              {doc.business.paymentInstructions && (
                <div><p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">Payment instructions</p><p className="mt-1 whitespace-pre-line">{doc.business.paymentInstructions}</p></div>
              )}
              {inv.notes && <div><p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">Notes</p><p className="mt-1 whitespace-pre-line">{inv.notes}</p></div>}
            </section>
          )}

          {payable && (
            <footer className="flex flex-col gap-3 border-t p-6 sm:flex-row sm:items-center sm:justify-between sm:p-8">
              <p className="text-sm text-muted-foreground">Pay securely by card with Stripe. You will be redirected to Stripe Checkout.</p>
              <PayButton token={token} label={`Pay ${money(inv.total)}`} />
            </footer>
          )}
        </article>
        <p className="mt-6 text-center text-xs text-muted-foreground">Powered by ClientFlow · Payments processed by Stripe</p>
      </div>
    </div>
  );
}
