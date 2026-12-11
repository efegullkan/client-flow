import { formatMoney } from "@/lib/money";
import { formatDate } from "@/lib/utils";

export interface InvoiceEmailData {
  businessName: string;
  clientName: string;
  invoiceNumber: string;
  title: string;
  amount: string;
  currency: string;
  dueDate: string;
  publicUrl: string;
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function layout(opts: { businessName: string; heading: string; intro: string; d: InvoiceEmailData; cta: string; footer: string }): string {
  const { d } = opts;
  const row = (k: string, v: string) =>
    `<tr><td style="padding:8px 0;color:#64748b;font-size:14px">${escapeHtml(k)}</td><td style="padding:8px 0;text-align:right;font-size:14px;font-weight:600;color:#0f172a">${escapeHtml(v)}</td></tr>`;
  return `<!doctype html><html><body style="margin:0;background:#f1f5f9;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="padding:32px 12px"><tr><td align="center">
<table role="presentation" width="560" cellpadding="0" cellspacing="0" style="max-width:560px;width:100%;background:#ffffff;border:1px solid #e2e8f0;border-radius:12px">
<tr><td style="padding:28px 32px 8px"><div style="font-size:13px;font-weight:600;color:#3b4fbf;letter-spacing:.02em">${escapeHtml(opts.businessName)}</div>
<h1 style="margin:12px 0 8px;font-size:20px;color:#0f172a">${escapeHtml(opts.heading)}</h1>
<p style="margin:0;font-size:14px;line-height:1.6;color:#334155">Hi ${escapeHtml(d.clientName)},<br/>${escapeHtml(opts.intro)}</p></td></tr>
<tr><td style="padding:16px 32px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-top:1px solid #e2e8f0;border-bottom:1px solid #e2e8f0">
${row("Invoice", d.invoiceNumber)}${row("Description", d.title)}${row("Amount", formatMoney(d.amount, d.currency))}${row("Due date", formatDate(d.dueDate))}
</table></td></tr>
<tr><td align="center" style="padding:8px 32px 28px"><a href="${escapeHtml(d.publicUrl)}" style="display:inline-block;background:#3b4fbf;color:#ffffff;text-decoration:none;font-size:14px;font-weight:600;padding:12px 24px;border-radius:8px">${escapeHtml(opts.cta)}</a>
<p style="margin:20px 0 0;font-size:12px;color:#94a3b8">${escapeHtml(opts.footer)}</p></td></tr>
</table></td></tr></table></body></html>`;
}

export function invoiceSentEmail(d: InvoiceEmailData) {
  return {
    subject: `Invoice ${d.invoiceNumber} from ${d.businessName}`,
    html: layout({
      businessName: d.businessName,
      heading: `Invoice ${d.invoiceNumber}`,
      intro: `${d.businessName} has sent you a new invoice. You can review it and pay securely online.`,
      d,
      cta: "View & pay invoice",
      footer: `If the button does not work, copy this link: ${d.publicUrl}`,
    }),
  };
}

export function invoiceReminderEmail(d: InvoiceEmailData, overdue: boolean) {
  return {
    subject: `${overdue ? "Overdue" : "Reminder"}: invoice ${d.invoiceNumber} from ${d.businessName}`,
    html: layout({
      businessName: d.businessName,
      heading: overdue ? `Invoice ${d.invoiceNumber} is overdue` : `Reminder: invoice ${d.invoiceNumber}`,
      intro: overdue
        ? "This is a friendly reminder that the invoice below is past its due date."
        : "This is a friendly reminder about the invoice below.",
      d,
      cta: "View & pay invoice",
      footer: `If you have already paid, please disregard this message. Link: ${d.publicUrl}`,
    }),
  };
}

export function paymentReceivedEmail(d: InvoiceEmailData) {
  return {
    subject: `Payment received for invoice ${d.invoiceNumber}`,
    html: layout({
      businessName: d.businessName,
      heading: "Payment received — thank you",
      intro: `We have received your payment of ${formatMoney(d.amount, d.currency)}. This email is your confirmation.`,
      d,
      cta: "View receipt",
      footer: `Invoice ${d.invoiceNumber} is now marked as paid.`,
    }),
  };
}
