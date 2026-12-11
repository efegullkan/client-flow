import type { Currency } from "@/lib/money";
import type { StoredInvoiceStatus } from "@/lib/invoice-status";

export type ProjectStatus = "planning" | "in_progress" | "on_hold" | "completed" | "cancelled";
export type PaymentStatus = "pending" | "succeeded" | "failed" | "expired" | "refunded";

export interface Profile {
  id: string;
  full_name: string | null;
  email: string | null;
  company_name: string | null;
  company_address: string | null;
  company_logo: string | null;
  phone: string | null;
  default_currency: Currency;
  invoice_prefix: string;
  default_tax_rate: string;
  payment_instructions: string | null;
  created_at: string;
  updated_at: string;
}

export interface Client {
  id: string;
  user_id: string;
  name: string;
  email: string | null;
  company_name: string | null;
  phone: string | null;
  address: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface Project {
  id: string;
  user_id: string;
  client_id: string;
  name: string;
  description: string | null;
  status: ProjectStatus;
  start_date: string | null;
  due_date: string | null;
  budget: string | null;
  created_at: string;
  updated_at: string;
  clients?: { id: string; name: string } | null;
}

export interface Invoice {
  id: string;
  user_id: string;
  client_id: string;
  project_id: string | null;
  invoice_number: string;
  title: string;
  description: string | null;
  status: StoredInvoiceStatus;
  issue_date: string;
  due_date: string;
  subtotal: string;
  tax_rate: string;
  tax_amount: string;
  discount_amount: string;
  total: string;
  currency: Currency;
  public_token: string;
  notes: string | null;
  created_at: string;
  updated_at: string;
  clients?: { id: string; name: string; email: string | null } | null;
  projects?: { id: string; name: string } | null;
}

export interface InvoiceItem {
  id: string;
  invoice_id: string;
  description: string;
  quantity: string;
  unit_price: string;
  total: string;
  created_at: string;
}

export interface Payment {
  id: string;
  user_id: string;
  invoice_id: string;
  stripe_checkout_session_id: string | null;
  stripe_payment_intent_id: string | null;
  amount: string;
  currency: Currency;
  status: PaymentStatus;
  paid_at: string | null;
  created_at: string;
  updated_at: string;
  invoices?: { id: string; invoice_number: string; clients?: { name: string } | null } | null;
}

export interface Paginated<T> {
  rows: T[];
  total: number;
  page: number;
  pageSize: number;
}
