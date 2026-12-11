import { describe, expect, it } from "vitest";
import { invoiceSchema } from "@/lib/validation/invoice";
import { projectSchema } from "@/lib/validation/project";
import { registerSchema } from "@/lib/validation/auth";
import { clientSchema } from "@/lib/validation/client";
import { buildInvoicePayload } from "@/server/services/invoice-service";

const CLIENT = "11111111-1111-4111-8111-111111111111";
const base = {
  client_id: CLIENT,
  project_id: "",
  title: "Website",
  description: "",
  issue_date: "2030-01-01",
  due_date: "2030-01-15",
  currency: "USD" as const,
  tax_rate: "10",
  discount_amount: "5",
  notes: "",
  items: [{ description: "Design", quantity: "2", unit_price: "100.00" }],
};

describe("invoice validation + server-side totals", () => {
  it("accepts a valid invoice", () => {
    expect(invoiceSchema.safeParse(base).success).toBe(true);
  });
  it("rejects empty items, bad dates, negative or malformed numbers", () => {
    expect(invoiceSchema.safeParse({ ...base, items: [] }).success).toBe(false);
    expect(invoiceSchema.safeParse({ ...base, due_date: "2029-12-31" }).success).toBe(false);
    expect(invoiceSchema.safeParse({ ...base, items: [{ description: "x", quantity: "0", unit_price: "1" }] }).success).toBe(false);
    expect(invoiceSchema.safeParse({ ...base, items: [{ description: "x", quantity: "1", unit_price: "-5" }] }).success).toBe(false);
    expect(invoiceSchema.safeParse({ ...base, items: [{ description: "x", quantity: "1", unit_price: "1e3" }] }).success).toBe(false);
    expect(invoiceSchema.safeParse({ ...base, tax_rate: "101" }).success).toBe(false);
    expect(invoiceSchema.safeParse({ ...base, currency: "XYZ" }).success).toBe(false);
    expect(invoiceSchema.safeParse({ ...base, client_id: "not-a-uuid" }).success).toBe(false);
  });
  it("ignores client-submitted totals: the payload is always recalculated", () => {
    const tampered = { ...base, total: "0.01", subtotal: "0.01", tax_amount: "0", items: [{ ...base.items[0]!, total: "0.01" }] };
    const parsed = invoiceSchema.parse(tampered);
    const { data, items } = buildInvoicePayload(parsed);
    expect(data.subtotal).toBe("200.00");
    expect(data.discount_amount).toBe("5.00");
    expect(data.tax_amount).toBe("19.50"); // (200 - 5) * 10%
    expect(data.total).toBe("214.50");
    expect(items[0]!.total).toBe("200.00");
  });
});

describe("other schemas", () => {
  it("validates registration passwords", () => {
    const ok = { full_name: "A", email: "a@b.co", password: "abcdef12", confirm_password: "abcdef12" };
    expect(registerSchema.safeParse(ok).success).toBe(true);
    expect(registerSchema.safeParse({ ...ok, password: "short1", confirm_password: "short1" }).success).toBe(false);
    expect(registerSchema.safeParse({ ...ok, password: "abcdefgh", confirm_password: "abcdefgh" }).success).toBe(false);
    expect(registerSchema.safeParse({ ...ok, confirm_password: "different1" }).success).toBe(false);
  });
  it("validates clients and projects", () => {
    expect(clientSchema.safeParse({ name: "" }).success).toBe(false);
    expect(clientSchema.safeParse({ name: "Acme", email: "nope" }).success).toBe(false);
    expect(clientSchema.safeParse({ name: "Acme", email: "" }).success).toBe(true);
    const p = { client_id: CLIENT, name: "P", status: "planning" as const, start_date: "2030-02-01", due_date: "2030-01-01" };
    expect(projectSchema.safeParse(p).success).toBe(false);
    expect(projectSchema.safeParse({ ...p, due_date: "2030-03-01", budget: "1000.50" }).success).toBe(true);
    expect(projectSchema.safeParse({ ...p, due_date: "2030-03-01", status: "bogus" }).success).toBe(false);
  });
});
