import { beforeEach, describe, expect, it, vi } from "vitest";
import { FakeDb } from "./helpers/fake-supabase";

const state = vi.hoisted(() => ({ db: null as unknown, stripe: null as unknown }));

vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => state.db }));
vi.mock("@/server/stripe/client", () => ({ getStripe: () => state.stripe }));
vi.mock("@/lib/env", async (orig) => ({ ...(await orig<typeof import("@/lib/env")>()), publicEnv: { supabaseUrl: "https://x.supabase.co", supabaseAnonKey: "k", appUrl: "https://app.test" } }));

import { CheckoutError, createCheckoutSessionForToken } from "@/server/stripe/checkout";
import { getPublicInvoice } from "@/server/services/public-invoice";

const TOKEN = "a".repeat(64);
const OTHER_TOKEN = "b".repeat(64);

function invoice(over: Record<string, unknown> = {}) {
  return {
    id: "11111111-1111-4111-8111-111111111111",
    user_id: "22222222-2222-4222-8222-222222222222",
    invoice_number: "INV-0001",
    title: "Website",
    status: "sent",
    total: "123.45",
    currency: "USD",
    public_token: TOKEN,
    clients: { email: "client@example.com", name: "Client", company_name: null, address: null },
    projects: null,
    issue_date: "2030-01-01",
    due_date: "2030-01-15",
    subtotal: "123.45",
    tax_rate: "0.00",
    tax_amount: "0.00",
    discount_amount: "0.00",
    description: null,
    notes: null,
    ...over,
  };
}

function fakeStripe() {
  const create = vi.fn<(params: unknown) => Promise<{ id: string; url: string; status: string }>>(async () => ({ id: "cs_new", url: "https://checkout.stripe.com/c/cs_new", status: "open" }));
  const retrieve = vi.fn();
  const expire = vi.fn(async () => ({}));
  return { checkout: { sessions: { create, retrieve, expire } }, create, retrieve, expire };
}

let stripe: ReturnType<typeof fakeStripe>;
let db: FakeDb;

function setup(inv: Record<string, unknown> | null, extra: Record<string, Record<string, unknown>[]> = {}) {
  db = new FakeDb({ invoices: inv ? [inv] : [], payments: [], invoice_items: [], profiles: [{ id: "22222222-2222-4222-8222-222222222222", company_name: "Acme", full_name: "Owner", company_address: null, email: "owner@acme.test", phone: null, company_logo: null, payment_instructions: null }], ...extra });
  state.db = db;
  stripe = fakeStripe();
  state.stripe = stripe;
}

beforeEach(() => setup(invoice()));

async function code(p: Promise<unknown>) {
  try {
    await p;
  } catch (e) {
    return e instanceof CheckoutError ? e.code : `other:${(e as Error).message}`;
  }
  return "no-error";
}

describe("Stripe Checkout creation", () => {
  it("takes the amount and currency from the database, in integer minor units", async () => {
    const res = await createCheckoutSessionForToken(TOKEN);
    expect(res.url).toContain("checkout.stripe.com");
    const arg = stripe.create.mock.calls[0]![0] as { line_items: { price_data: { unit_amount: number; currency: string } }[]; metadata: Record<string, string>; success_url: string };
    expect(arg.line_items[0]!.price_data.unit_amount).toBe(12345);
    expect(arg.line_items[0]!.price_data.currency).toBe("usd");
    expect(arg.metadata.invoice_id).toBe("11111111-1111-4111-8111-111111111111");
    expect(arg.success_url).toBe(`https://app.test/invoice/${TOKEN}?checkout=success`);
  });

  it("records a pending payment row with the stripe session id", async () => {
    await createCheckoutSessionForToken(TOKEN);
    expect(db.tables.payments).toHaveLength(1);
    expect(db.tables.payments![0]).toMatchObject({ stripe_checkout_session_id: "cs_new", status: "pending", amount: "123.45", currency: "USD" });
  });

  it("uses the correct exponent for zero-decimal currencies", async () => {
    setup(invoice({ currency: "JPY", total: "1500.00" }));
    await createCheckoutSessionForToken(TOKEN);
    const arg = stripe.create.mock.calls[0]![0] as { line_items: { price_data: { unit_amount: number } }[] };
    expect(arg.line_items[0]!.price_data.unit_amount).toBe(1500);
  });

  it("rejects malformed and unknown tokens without hitting Stripe", async () => {
    expect(await code(createCheckoutSessionForToken("short"))).toBe("not_found");
    expect(await code(createCheckoutSessionForToken(OTHER_TOKEN))).toBe("not_found");
    expect(stripe.create).not.toHaveBeenCalled();
  });

  it.each([
    ["draft", "not_found"],
    ["paid", "already_paid"],
    ["cancelled", "not_payable"],
  ])("refuses to start a payment for a %s invoice", async (status, expected) => {
    setup(invoice({ status }));
    expect(await code(createCheckoutSessionForToken(TOKEN))).toBe(expected);
    expect(stripe.create).not.toHaveBeenCalled();
  });

  it("refuses a zero-amount invoice", async () => {
    setup(invoice({ total: "0.00" }));
    expect(await code(createCheckoutSessionForToken(TOKEN))).toBe("not_payable");
  });

  it("refuses when a succeeded payment already exists", async () => {
    setup(invoice(), { payments: [{ id: "p1", invoice_id: "11111111-1111-4111-8111-111111111111", status: "succeeded" }] });
    expect(await code(createCheckoutSessionForToken(TOKEN))).toBe("already_paid");
  });

  it("allows paying an overdue invoice", async () => {
    setup(invoice({ status: "overdue" }));
    expect(await code(createCheckoutSessionForToken(TOKEN))).toBe("no-error");
  });

  it("reuses a still-open Checkout Session instead of creating a duplicate", async () => {
    setup(invoice(), { payments: [{ id: "p1", invoice_id: "11111111-1111-4111-8111-111111111111", status: "pending", stripe_checkout_session_id: "cs_old" }] });
    stripe.retrieve.mockResolvedValue({ id: "cs_old", status: "open", url: "https://checkout.stripe.com/c/cs_old" });
    const res = await createCheckoutSessionForToken(TOKEN);
    expect(res.url).toContain("cs_old");
    expect(stripe.create).not.toHaveBeenCalled();
  });

  it("creates a new session when the previous one expired", async () => {
    setup(invoice(), { payments: [{ id: "p1", invoice_id: "11111111-1111-4111-8111-111111111111", status: "pending", stripe_checkout_session_id: "cs_old" }] });
    stripe.retrieve.mockResolvedValue({ id: "cs_old", status: "expired", url: null });
    await createCheckoutSessionForToken(TOKEN);
    expect(stripe.create).toHaveBeenCalledTimes(1);
    expect(db.tables.payments!.find((p) => p.id === "p1")!.status).toBe("expired");
  });

  it("surfaces Stripe failures as a friendly error and records nothing", async () => {
    stripe.create.mockRejectedValueOnce(new Error("Stripe is down: sk_live_secret"));
    try {
      await createCheckoutSessionForToken(TOKEN);
      expect.unreachable();
    } catch (e) {
      expect(e).toBeInstanceOf(CheckoutError);
      expect((e as Error).message).not.toContain("sk_live");
    }
    expect(db.tables.payments).toHaveLength(0);
  });
});

describe("public invoice access", () => {
  it("does not touch the database for malformed tokens", async () => {
    expect(await getPublicInvoice("../../etc/passwd")).toBeNull();
    expect(await getPublicInvoice("A".repeat(64))).toBeNull();
    expect(db.calls).toHaveLength(0);
  });

  it("returns null for an unknown token and never exposes another invoice", async () => {
    expect(await getPublicInvoice(OTHER_TOKEN)).toBeNull();
  });

  it("never serves drafts", async () => {
    setup(invoice({ status: "draft" }));
    expect(await getPublicInvoice(TOKEN)).toBeNull();
  });

  it("returns the client-facing document without internal ids or owner user data", async () => {
    const res = await getPublicInvoice(TOKEN);
    expect(res).not.toBeNull();
    const json = JSON.stringify(res!.document);
    expect(json).not.toContain("11111111-1111-4111-8111-111111111111"); // invoice id
    expect(json).not.toContain("22222222-2222-4222-8222-222222222222"); // owner user id
    expect(json).not.toContain("user_id");
    expect(json).not.toContain(TOKEN);
    expect(res!.document.invoice.number).toBe("INV-0001");
    expect(res!.document.business.name).toBe("Acme");
    expect(res!.payable).toBe(true);
  });

  it("marks paid and cancelled invoices as not payable", async () => {
    setup(invoice({ status: "paid" }));
    expect((await getPublicInvoice(TOKEN))!.payable).toBe(false);
    setup(invoice({ status: "cancelled" }));
    expect((await getPublicInvoice(TOKEN))!.payable).toBe(false);
  });

  it("shows a sent invoice past its due date as overdue and still payable", async () => {
    setup(invoice({ due_date: "2020-01-01" }));
    const res = await getPublicInvoice(TOKEN);
    expect(res!.document.invoice.status).toBe("overdue");
    expect(res!.payable).toBe(true);
  });
});
