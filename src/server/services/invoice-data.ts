import "server-only";
import type { Invoice, InvoiceItem, Profile } from "@/types/domain";
import { publicEnv } from "@/lib/env";

/** Validated invoice snapshot shared by the app UI, public portal, emails and the PDF. */
export interface InvoiceDocument {
  invoice: {
    number: string;
    title: string;
    description: string | null;
    status: string; // effective status (draft/sent/paid/overdue/cancelled)
    issueDate: string;
    dueDate: string;
    currency: string;
    subtotal: string;
    taxRate: string;
    taxAmount: string;
    discountAmount: string;
    total: string;
    notes: string | null;
  };
  business: {
    name: string;
    address: string | null;
    email: string | null;
    phone: string | null;
    logoUrl: string | null;
    paymentInstructions: string | null;
  };
  client: { name: string; company: string | null; email: string | null; address: string | null };
  project: string | null;
  items: { description: string; quantity: string; unitPrice: string; total: string }[];
}

export function publicInvoiceUrl(token: string): string {
  return `${publicEnv.appUrl}/invoice/${token}`;
}

export function buildDocument(args: {
  invoice: Pick<
    Invoice,
    "invoice_number" | "title" | "description" | "issue_date" | "due_date" | "currency" | "subtotal" | "tax_rate" | "tax_amount" | "discount_amount" | "total" | "notes"
  >;
  effectiveStatus: string;
  profile: Pick<Profile, "company_name" | "full_name" | "company_address" | "email" | "phone" | "company_logo" | "payment_instructions">;
  client: { name: string; company_name: string | null; email: string | null; address: string | null };
  projectName: string | null;
  items: Pick<InvoiceItem, "description" | "quantity" | "unit_price" | "total">[];
}): InvoiceDocument {
  const { invoice: i, profile: p } = args;
  return {
    invoice: {
      number: i.invoice_number,
      title: i.title,
      description: i.description,
      status: args.effectiveStatus,
      issueDate: i.issue_date,
      dueDate: i.due_date,
      currency: i.currency,
      subtotal: i.subtotal,
      taxRate: i.tax_rate,
      taxAmount: i.tax_amount,
      discountAmount: i.discount_amount,
      total: i.total,
      notes: i.notes,
    },
    business: {
      name: p.company_name || p.full_name || "Your business",
      address: p.company_address,
      email: p.email,
      phone: p.phone,
      logoUrl: p.company_logo,
      paymentInstructions: p.payment_instructions,
    },
    client: { name: args.client.name, company: args.client.company_name, email: args.client.email, address: args.client.address },
    project: args.projectName,
    items: args.items.map((it) => ({ description: it.description, quantity: it.quantity, unitPrice: it.unit_price, total: it.total })),
  };
}
