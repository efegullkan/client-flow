import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { publicEnv } from "@/lib/env";
import { toMinorUnits } from "@/lib/money";
import { isPayable } from "@/lib/invoice-status";
import { logError } from "@/server/logger";
import { getStripe } from "./client";
import { PUBLIC_TOKEN_RE } from "@/server/services/public-invoice";

export class CheckoutError extends Error {
  constructor(
    public code: "not_found" | "not_payable" | "already_paid" | "stripe",
    message: string,
  ) {
    super(message);
  }
}

interface InvoiceRow {
  id: string;
  user_id: string;
  invoice_number: string;
  title: string;
  status: "draft" | "sent" | "paid" | "overdue" | "cancelled";
  total: string;
  currency: string;
  clients: { email: string | null } | null;
}

/**
 * Creates (or reuses) a Stripe Checkout Session for a public invoice token.
 * The amount ALWAYS comes from the database – the browser only supplies the token.
 */
export async function createCheckoutSessionForToken(token: string): Promise<{ url: string }> {
  if (!PUBLIC_TOKEN_RE.test(token)) throw new CheckoutError("not_found", "Invoice not found.");
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("invoices")
    .select("id, user_id, invoice_number, title, status, total, currency, clients(email)")
    .eq("public_token", token)
    .neq("status", "draft")
    .maybeSingle();
  if (error) throw new Error(`checkout.invoice: ${error.message}`);
  if (!data) throw new CheckoutError("not_found", "Invoice not found.");
  const invoice = data as unknown as InvoiceRow;

  if (invoice.status === "paid") throw new CheckoutError("already_paid", "This invoice has already been paid.");
  if (!isPayable(invoice.status, invoice.total)) throw new CheckoutError("not_payable", "This invoice cannot be paid online.");

  const { data: succeeded } = await admin.from("payments").select("id").eq("invoice_id", invoice.id).eq("status", "succeeded").limit(1);
  if (succeeded && succeeded.length > 0) throw new CheckoutError("already_paid", "This invoice has already been paid.");

  const stripe = getStripe();

  // Reuse a still-open session instead of creating duplicates.
  const { data: pending } = await admin
    .from("payments")
    .select("id, stripe_checkout_session_id")
    .eq("invoice_id", invoice.id)
    .eq("status", "pending")
    .order("created_at", { ascending: false });
  for (const p of (pending ?? []) as { id: string; stripe_checkout_session_id: string | null }[]) {
    if (!p.stripe_checkout_session_id) continue;
    try {
      const existing = await stripe.checkout.sessions.retrieve(p.stripe_checkout_session_id);
      if (existing.status === "open" && existing.url) return { url: existing.url };
      await admin.from("payments").update({ status: "expired" }).eq("id", p.id).eq("status", "pending");
    } catch (e) {
      logError("checkout.reuse", e);
    }
  }

  const minor = toMinorUnits(invoice.total, invoice.currency);
  let session;
  try {
    session = await stripe.checkout.sessions.create({
      mode: "payment",
      client_reference_id: invoice.id,
      customer_email: invoice.clients?.email || undefined,
      line_items: [
        {
          quantity: 1,
          price_data: {
            currency: invoice.currency.toLowerCase(),
            unit_amount: minor,
            product_data: { name: `Invoice ${invoice.invoice_number}`, description: invoice.title.slice(0, 250) },
          },
        },
      ],
      metadata: { invoice_id: invoice.id, invoice_number: invoice.invoice_number },
      payment_intent_data: { metadata: { invoice_id: invoice.id, invoice_number: invoice.invoice_number } },
      success_url: `${publicEnv.appUrl}/invoice/${token}?checkout=success`,
      cancel_url: `${publicEnv.appUrl}/invoice/${token}?checkout=cancelled`,
      expires_at: Math.floor(Date.now() / 1000) + 60 * 60,
    });
  } catch (e) {
    logError("checkout.create", e, { invoice: invoice.invoice_number });
    throw new CheckoutError("stripe", "We could not start the payment. Please try again in a moment.");
  }
  if (!session.url) throw new CheckoutError("stripe", "Stripe did not return a checkout URL.");

  const { error: insertError } = await admin.from("payments").insert({
    user_id: invoice.user_id,
    invoice_id: invoice.id,
    stripe_checkout_session_id: session.id,
    amount: invoice.total,
    currency: invoice.currency,
    status: "pending",
  });
  if (insertError) {
    logError("checkout.record", new Error(insertError.message));
    await stripe.checkout.sessions.expire(session.id).catch(() => undefined);
    throw new CheckoutError("stripe", "We could not start the payment. Please try again.");
  }
  return { url: session.url };
}

/** Expires open sessions for an invoice (used when cancelling). Caller must have verified ownership. */
export async function expireOpenCheckoutSessions(invoiceId: string): Promise<void> {
  const admin = createAdminClient();
  const stripe = getStripe();
  const { data } = await admin.from("payments").select("id, stripe_checkout_session_id").eq("invoice_id", invoiceId).eq("status", "pending");
  for (const p of (data ?? []) as { id: string; stripe_checkout_session_id: string | null }[]) {
    if (p.stripe_checkout_session_id) {
      await stripe.checkout.sessions.expire(p.stripe_checkout_session_id).catch((e) => logError("checkout.expire", e));
    }
    await admin.from("payments").update({ status: "expired" }).eq("id", p.id).eq("status", "pending");
  }
}
