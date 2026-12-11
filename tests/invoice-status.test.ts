import { describe, expect, it } from "vitest";
import { canTransition, effectiveStatus, isEditable, isPayable } from "@/lib/invoice-status";

describe("invoice status transitions", () => {
  it("never lets a user (or system) set paid; only the Stripe webhook can", () => {
    expect(canTransition("sent", "paid", "user")).toBe(false);
    expect(canTransition("draft", "paid", "user")).toBe(false);
    expect(canTransition("overdue", "paid", "system")).toBe(false);
    expect(canTransition("sent", "paid", "stripe_webhook")).toBe(true);
    expect(canTransition("overdue", "paid", "stripe_webhook")).toBe(true);
  });
  it("does not allow paying a draft or cancelled invoice, even from the webhook", () => {
    expect(canTransition("draft", "paid", "stripe_webhook")).toBe(false);
    expect(canTransition("cancelled", "paid", "stripe_webhook")).toBe(false);
  });
  it("treats paid and cancelled as final", () => {
    for (const to of ["draft", "sent", "cancelled", "overdue"] as const) {
      expect(canTransition("paid", to, "user")).toBe(false);
      expect(canTransition("cancelled", to, "user")).toBe(false);
    }
  });
  it("allows the normal user flow", () => {
    expect(canTransition("draft", "sent", "user")).toBe(true);
    expect(canTransition("draft", "cancelled", "user")).toBe(true);
    expect(canTransition("sent", "cancelled", "user")).toBe(true);
    expect(canTransition("sent", "draft", "user")).toBe(false);
  });
});

describe("effective (overdue) status", () => {
  it("derives overdue from the due date", () => {
    expect(effectiveStatus("sent", "2024-01-01", "2024-01-02")).toBe("overdue");
    expect(effectiveStatus("sent", "2024-01-02", "2024-01-02")).toBe("sent");
    expect(effectiveStatus("sent", "2024-01-03", "2024-01-02")).toBe("sent");
  });
  it("never marks paid, cancelled or draft invoices overdue", () => {
    expect(effectiveStatus("paid", "2020-01-01", "2024-01-02")).toBe("paid");
    expect(effectiveStatus("cancelled", "2020-01-01", "2024-01-02")).toBe("cancelled");
    expect(effectiveStatus("draft", "2020-01-01", "2024-01-02")).toBe("draft");
  });
  it("only drafts are editable; only open invoices with an amount are payable", () => {
    expect(isEditable("draft")).toBe(true);
    expect(isEditable("sent")).toBe(false);
    expect(isPayable("sent", "10.00")).toBe(true);
    expect(isPayable("overdue", "10.00")).toBe(true);
    expect(isPayable("sent", "0.00")).toBe(false);
    for (const s of ["draft", "paid", "cancelled"] as const) expect(isPayable(s, "10.00")).toBe(false);
  });
});
