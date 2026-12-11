import "server-only";
import type Stripe from "stripe";
import { fromMinorUnits } from "@/lib/money";
import { logError, logInfo } from "@/server/logger";

/** Persistence boundary for the webhook handler (Supabase in production, in-memory in tests). */
export interface WebhookStore {
  /** Insert the event id. "duplicate" => already fully processed. "retry" => seen but not finished. */
  claimEvent(id: string, type: string): Promise<"new" | "duplicate" | "retry">;
  markProcessed(id: string): Promise<void>;
  applySuccessfulPayment(args: {
    sessionId: string;
    paymentIntentId: string | null;
    invoiceId: string;
    amount: string;
    currency: string;
    paidAt: string;
  }): Promise<{ outcome: string; userId: string; invoiceId?: string }>;
  setPaymentStatus(sessionId: string, status: "failed" | "expired"): Promise<void>;
}

export interface WebhookNotifier {
  paymentReceived(invoiceId: string): Promise<void>;
}

export type WebhookResult = { status: number; body: string };

export function parseStripeEvent(stripe: Stripe, rawBody: string, signature: string | null, secret: string): Stripe.Event {
  if (!signature) throw new SignatureError("Missing stripe-signature header");
  try {
    return stripe.webhooks.constructEvent(rawBody, signature, secret);
  } catch {
    throw new SignatureError("Invalid signature");
  }
}

export class SignatureError extends Error {}

export async function handleStripeEvent(event: Stripe.Event, store: WebhookStore, notifier: WebhookNotifier): Promise<WebhookResult> {
  const claim = await store.claimEvent(event.id, event.type);
  if (claim === "duplicate") return { status: 200, body: "duplicate" };

  try {
    switch (event.type) {
      case "checkout.session.completed":
      case "checkout.session.async_payment_succeeded": {
        const session = event.data.object as Stripe.Checkout.Session;
        // For delayed payment methods "completed" fires before funds arrive: wait for async_payment_succeeded.
        if (session.payment_status === "paid" || session.payment_status === "no_payment_required") {
          await onPaid(session, store, notifier);
        }
        break;
      }
      case "checkout.session.expired":
        await store.setPaymentStatus((event.data.object as Stripe.Checkout.Session).id, "expired");
        break;
      case "checkout.session.async_payment_failed":
        await store.setPaymentStatus((event.data.object as Stripe.Checkout.Session).id, "failed");
        break;
      default:
        logInfo("webhook", `Ignoring event type ${event.type}`);
    }
    await store.markProcessed(event.id);
    return { status: 200, body: "ok" };
  } catch (e) {
    if (e instanceof PermanentWebhookError) {
      // Retrying cannot help (e.g. amount mismatch): record, alert in logs, acknowledge.
      logError("webhook.permanent", e, { event: event.id, type: event.type });
      await store.markProcessed(event.id);
      return { status: 200, body: "rejected" };
    }
    logError("webhook.process", e, { event: event.id, type: event.type });
    return { status: 500, body: "processing_error" }; // Stripe will retry; claim stays "retry"
  }
}

export class PermanentWebhookError extends Error {}

async function onPaid(session: Stripe.Checkout.Session, store: WebhookStore, notifier: WebhookNotifier) {
  const invoiceId = session.metadata?.invoice_id ?? session.client_reference_id;
  if (!invoiceId) throw new PermanentWebhookError("Checkout session has no invoice reference");
  if (session.amount_total == null || !session.currency) throw new PermanentWebhookError("Checkout session has no amount");
  const currency = session.currency.toUpperCase();
  let amount: string;
  try {
    amount = fromMinorUnits(session.amount_total, currency);
  } catch (e) {
    throw new PermanentWebhookError(`Unsupported currency ${currency}: ${(e as Error).message}`);
  }
  const intent = typeof session.payment_intent === "string" ? session.payment_intent : (session.payment_intent?.id ?? null);

  let result;
  try {
    result = await store.applySuccessfulPayment({
      sessionId: session.id,
      paymentIntentId: intent,
      invoiceId,
      amount,
      currency,
      paidAt: new Date().toISOString(),
    });
  } catch (e) {
    const msg = (e as Error).message ?? "";
    if (msg.includes("amount_mismatch") || msg.includes("invoice_not_found")) throw new PermanentWebhookError(msg);
    throw e;
  }
  if (result.outcome === "paid") {
    await notifier.paymentReceived(invoiceId).catch((e) => logError("webhook.notify", e));
  } else if (result.outcome === "duplicate_payment") {
    logError("webhook.duplicate-payment", new Error("Customer paid an already-paid invoice; manual refund needed"), { invoiceId, session: session.id });
  }
}
