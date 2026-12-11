import { describe, expect, it } from "vitest";
import { renderInvoicePdf } from "@/server/pdf/invoice-pdf";
import { invoiceSentEmail, paymentReceivedEmail, escapeHtml } from "@/server/email/templates";
import type { InvoiceDocument } from "@/server/services/invoice-data";

const doc: InvoiceDocument = {
  invoice: {
    number: "INV-0042", title: "Website <b>redesign</b>", description: "Phase 1", status: "sent", issueDate: "2030-01-01", dueDate: "2030-01-15",
    currency: "USD", subtotal: "200.00", taxRate: "10.00", taxAmount: "19.50", discountAmount: "5.00", total: "214.50", notes: "Thanks!",
  },
  business: { name: "Northwind Studio", address: "42 Harbor St", email: "hi@northwind.test", phone: "+1 555 0100", logoUrl: null, paymentInstructions: "Bank transfer to IBAN 123" },
  client: { name: "Acme", company: "Acme Inc", email: "a@acme.test", address: "1 Market St" },
  project: "Redesign",
  items: [{ description: "Design", quantity: "2.00", unitPrice: "100.00", total: "200.00" }],
};

describe("PDF generation", () => {
  it("renders a valid PDF document from the validated invoice data", async () => {
    const buf = await renderInvoicePdf(doc);
    expect(buf.subarray(0, 5).toString()).toBe("%PDF-");
    expect(buf.length).toBeGreaterThan(2000);
  }, 30_000);

  it("renders many line items across pages without failing", async () => {
    const many = { ...doc, items: Array.from({ length: 80 }, (_, i) => ({ description: `Item ${i + 1} `.repeat(6), quantity: "1.00", unitPrice: "10.00", total: "10.00" })) };
    const buf = await renderInvoicePdf(many);
    expect(buf.subarray(0, 5).toString()).toBe("%PDF-");
  }, 30_000);
});

describe("email templates", () => {
  const data = { businessName: "Acme <script>", clientName: "Jo & Co", invoiceNumber: "INV-1", title: "T", amount: "10.00", currency: "USD", dueDate: "2030-01-15", publicUrl: "https://app.test/invoice/abc" };
  it("escapes user-controlled text", () => {
    const { html, subject } = invoiceSentEmail(data);
    expect(html).not.toContain("<script>");
    expect(html).toContain("Acme &lt;script&gt;");
    expect(html).toContain("Jo &amp; Co");
    expect(subject).toContain("INV-1");
  });
  it("includes invoice number, amount, due date and the public link", () => {
    const { html } = invoiceSentEmail(data);
    for (const s of ["INV-1", "$10.00", "Jan 15, 2030", "https://app.test/invoice/abc"]) expect(html).toContain(s);
    expect(paymentReceivedEmail(data).subject).toContain("Payment received");
  });
  it("escapeHtml handles quotes", () => {
    expect(escapeHtml(`"'<>&`)).toBe("&quot;&#39;&lt;&gt;&amp;");
  });
});
