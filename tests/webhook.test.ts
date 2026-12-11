import { beforeEach, describe, expect, it, vi } from "vitest";
import Stripe from "stripe";
import { handleStripeEvent, parseStripeEvent, SignatureError, type WebhookNotifier, type WebhookStore } from "@/server/stripe/webhook";

const SECRET = "whsec_test_secret_for_unit_tests";
const stripe = new Stripe("sk_test_dummy_key_for_unit_tests");

function signedEvent(event: object, secret = SECRET) {
  const payload = JSON.stringify(event);
  const header = stripe.webhooks.generateTestHeaderString({ payload, secret });
  return { payload, header };
}

function completedEvent(over: { id?: string; sessionId?: string; amount?: number; currency?: string; paymentStatus?: string; invoiceId?: string | null } = {}) {
  return {
    id: over.id ?? "evt_1",
    object: "event",
    type: "checkout.session.completed",
    data: {
      object: {
        id: over.sessionId ?? "cs_test_1",
        object: "checkout.session",
        payment_status: over.paymentStatus ?? "paid",
        amount_total: over.amount ?? 12345,
        currency: over.currency ?? "usd",
        payment_intent: "pi_test_1",
        metadata: over.invoiceId === null ? {} : { invoice_id: over.invoiceId ?? "inv-1" },
        client_reference_id: null,
      },
    },
  } as unknown as Stripe.Event;
}

/** In-memory store that mirrors the semantics of the SQL function apply_successful_payment. */
class MemoryStore implements WebhookStore {
  events = new Map<string, { processed: boolean }>();
  invoices = new Map<string, { status: string; total: string; currency: string }>([["inv-1", { status: "sent", total: "123.45", currency: "USD" }]]);
  payments = new Map<string, { status: string; invoiceId: string }>();
  failNextApply = false;
  applyCalls = 0;

  async claimEvent(id: string) {
    const e = this.events.get(id);
    if (!e) {
      this.events.set(id, { processed: false });
      return "new" as const;
    }
    return e.processed ? ("duplicate" as const) : ("retry" as const);
  }
  async markProcessed(id: string) {
    this.events.get(id)!.processed = true;
  }
  async applySuccessfulPayment(a: Parameters<WebhookStore["applySuccessfulPayment"]>[0]) {
    this.applyCalls++;
    if (this.failNextApply) {
      this.failNextApply = false;
      throw new Error("connection reset");
    }
    const inv = this.invoices.get(a.invoiceId);
    if (!inv) throw new Error("invoice_not_found");
    if (inv.total !== a.amount || inv.currency !== a.currency) throw new Error("amount_mismatch");
    if (this.payments.get(a.sessionId)?.status === "succeeded") return { outcome: "already_processed", userId: "u1" };
    this.payments.set(a.sessionId, { status: "succeeded", invoiceId: a.invoiceId });
    if (inv.status === "sent" || inv.status === "overdue") {
      inv.status = "paid";
      return { outcome: "paid", userId: "u1", invoiceId: a.invoiceId };
    }
    return { outcome: inv.status === "paid" ? "duplicate_payment" : `payment_on_${inv.status}`, userId: "u1" };
  }
  async setPaymentStatus(sessionId: string, status: "failed" | "expired") {
    const p = this.payments.get(sessionId) ?? { status: "pending", invoiceId: "inv-1" };
    if (p.status === "pending") p.status = status;
    this.payments.set(sessionId, p);
  }
}

describe("webhook signature verification", () => {
  const event = { id: "evt_sig", object: "event", type: "ping", data: { object: {} } };
  it("accepts a correctly signed payload", () => {
    const { payload, header } = signedEvent(event);
    expect(parseStripeEvent(stripe, payload, header, SECRET).id).toBe("evt_sig");
  });
  it("rejects a missing signature header", () => {
    expect(() => parseStripeEvent(stripe, JSON.stringify(event), null, SECRET)).toThrow(SignatureError);
  });
  it("rejects a tampered body", () => {
    const { payload, header } = signedEvent(event);
    expect(() => parseStripeEvent(stripe, payload.replace("evt_sig", "evt_evil"), header, SECRET)).toThrow(SignatureError);
  });
  it("rejects a signature made with a different secret", () => {
    const { payload, header } = signedEvent(event, "whsec_attacker_secret");
    expect(() => parseStripeEvent(stripe, payload, header, SECRET)).toThrow(SignatureError);
  });
  it("rejects a garbage signature", () => {
    expect(() => parseStripeEvent(stripe, JSON.stringify(event), "t=1,v1=abc", SECRET)).toThrow(SignatureError);
  });
  it("rejects a stale timestamp (replay protection)", () => {
    const payload = JSON.stringify(event);
    const old = Math.floor(Date.now() / 1000) - 60 * 60;
    const header = stripe.webhooks.generateTestHeaderString({ payload, secret: SECRET, timestamp: old });
    expect(() => parseStripeEvent(stripe, payload, header, SECRET)).toThrow(SignatureError);
  });
});

describe("webhook processing", () => {
  let store: MemoryStore;
  let notifier: WebhookNotifier & { paymentReceived: ReturnType<typeof vi.fn> };
  beforeEach(() => {
    store = new MemoryStore();
    notifier = { paymentReceived: vi.fn(async () => undefined) };
  });

  it("marks the invoice paid, records the payment and sends one receipt", async () => {
    const res = await handleStripeEvent(completedEvent(), store, notifier);
    expect(res.status).toBe(200);
    expect(store.invoices.get("inv-1")!.status).toBe("paid");
    expect(store.payments.get("cs_test_1")!.status).toBe("succeeded");
    expect(notifier.paymentReceived).toHaveBeenCalledTimes(1);
  });

  it("is idempotent: redelivering the same event id does nothing", async () => {
    await handleStripeEvent(completedEvent(), store, notifier);
    const again = await handleStripeEvent(completedEvent(), store, notifier);
    expect(again.body).toBe("duplicate");
    expect(store.applyCalls).toBe(1);
    expect(store.payments.size).toBe(1);
    expect(notifier.paymentReceived).toHaveBeenCalledTimes(1);
  });

  it("does not create a second payment when a different event id carries the same session", async () => {
    await handleStripeEvent(completedEvent({ id: "evt_a" }), store, notifier);
    await handleStripeEvent(completedEvent({ id: "evt_b" }), store, notifier);
    expect(store.payments.size).toBe(1);
    expect(notifier.paymentReceived).toHaveBeenCalledTimes(1);
  });

  it("flags a second payment for an already paid invoice without a second receipt", async () => {
    await handleStripeEvent(completedEvent({ id: "evt_a", sessionId: "cs_1" }), store, notifier);
    const res = await handleStripeEvent(completedEvent({ id: "evt_b", sessionId: "cs_2" }), store, notifier);
    expect(res.status).toBe(200);
    expect(store.invoices.get("inv-1")!.status).toBe("paid");
    expect(notifier.paymentReceived).toHaveBeenCalledTimes(1);
  });

  it("rejects (without paying) when the amount does not match the invoice", async () => {
    const res = await handleStripeEvent(completedEvent({ amount: 100 }), store, notifier);
    expect(res.body).toBe("rejected");
    expect(store.invoices.get("inv-1")!.status).toBe("sent");
    expect(notifier.paymentReceived).not.toHaveBeenCalled();
  });

  it("rejects when the currency does not match", async () => {
    await handleStripeEvent(completedEvent({ currency: "eur" }), store, notifier);
    expect(store.invoices.get("inv-1")!.status).toBe("sent");
  });

  it("never pays a cancelled or draft invoice", async () => {
    store.invoices.get("inv-1")!.status = "cancelled";
    await handleStripeEvent(completedEvent(), store, notifier);
    expect(store.invoices.get("inv-1")!.status).toBe("cancelled");
    expect(notifier.paymentReceived).not.toHaveBeenCalled();
  });

  it("ignores sessions that are not paid yet (async payment methods)", async () => {
    await handleStripeEvent(completedEvent({ paymentStatus: "unpaid" }), store, notifier);
    expect(store.applyCalls).toBe(0);
    expect(store.invoices.get("inv-1")!.status).toBe("sent");
  });

  it("rejects sessions without an invoice reference", async () => {
    const res = await handleStripeEvent(completedEvent({ invoiceId: null }), store, notifier);
    expect(res.body).toBe("rejected");
    expect(store.applyCalls).toBe(0);
  });

  it("returns 500 on a transient failure and lets Stripe's retry succeed", async () => {
    store.failNextApply = true;
    const first = await handleStripeEvent(completedEvent(), store, notifier);
    expect(first.status).toBe(500);
    expect(store.invoices.get("inv-1")!.status).toBe("sent");
    const retry = await handleStripeEvent(completedEvent(), store, notifier);
    expect(retry.status).toBe(200);
    expect(store.invoices.get("inv-1")!.status).toBe("paid");
    expect(notifier.paymentReceived).toHaveBeenCalledTimes(1);
  });

  it("still acknowledges the event when the receipt email fails", async () => {
    notifier.paymentReceived.mockRejectedValueOnce(new Error("resend down"));
    const res = await handleStripeEvent(completedEvent(), store, notifier);
    expect(res.status).toBe(200);
    expect(store.invoices.get("inv-1")!.status).toBe("paid");
  });

  it("marks expired checkout sessions as expired", async () => {
    store.payments.set("cs_test_1", { status: "pending", invoiceId: "inv-1" });
    const evt = { ...completedEvent(), type: "checkout.session.expired" } as unknown as Stripe.Event;
    await handleStripeEvent(evt, store, notifier);
    expect(store.payments.get("cs_test_1")!.status).toBe("expired");
    expect(store.invoices.get("inv-1")!.status).toBe("sent");
  });

  it("does not downgrade a succeeded payment when an expired event arrives later", async () => {
    await handleStripeEvent(completedEvent(), store, notifier);
    const evt = { ...completedEvent({ id: "evt_exp" }), type: "checkout.session.expired" } as unknown as Stripe.Event;
    await handleStripeEvent(evt, store, notifier);
    expect(store.payments.get("cs_test_1")!.status).toBe("succeeded");
  });

  it("acknowledges unrelated event types", async () => {
    const evt = { id: "evt_x", type: "customer.created", data: { object: {} } } as unknown as Stripe.Event;
    expect((await handleStripeEvent(evt, store, notifier)).status).toBe(200);
  });
});
