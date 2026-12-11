import { describe, expect, it } from "vitest";
import { calculateInvoice } from "@/lib/invoice-calc";
import { fromMinorUnits, toDbMoney, toMinorUnits } from "@/lib/money";

describe("calculateInvoice", () => {
  it("computes line totals, subtotal, tax and total", () => {
    const r = calculateInvoice(
      [
        { quantity: "2", unit_price: "49.99" },
        { quantity: "1.5", unit_price: "100" },
      ],
      "10",
      "0",
    );
    expect(r.items.map((i) => i.total)).toEqual(["99.98", "150.00"]);
    expect(r.subtotal).toBe("249.98");
    expect(r.tax_amount).toBe("25.00"); // 249.98 * 10% = 24.998 -> 25.00
    expect(r.total).toBe("274.98");
  });

  it("applies the discount before tax", () => {
    const r = calculateInvoice([{ quantity: "1", unit_price: "200.00" }], "20", "50");
    expect(r.subtotal).toBe("200.00");
    expect(r.discount_amount).toBe("50.00");
    expect(r.taxable_amount).toBe("150.00");
    expect(r.tax_amount).toBe("30.00");
    expect(r.total).toBe("180.00");
  });

  it("is decimal-safe where floating point is not (0.1 + 0.2, 1.005)", () => {
    const r = calculateInvoice(
      [
        { quantity: "1", unit_price: "0.10" },
        { quantity: "1", unit_price: "0.20" },
      ],
      "0",
      "0",
    );
    expect(r.subtotal).toBe("0.30");
    expect(calculateInvoice([{ quantity: "1", unit_price: "1.005" }], "0", "0").items[0]!.unit_price).toBe("1.01");
  });

  it("rounds half up on tax", () => {
    // 33.33 * 7.5% = 2.49975 -> 2.50
    const r = calculateInvoice([{ quantity: "1", unit_price: "33.33" }], "7.5", "0");
    expect(r.tax_amount).toBe("2.50");
    expect(r.total).toBe("35.83");
  });

  it("clamps a discount that exceeds the subtotal and ignores negatives", () => {
    expect(calculateInvoice([{ quantity: "1", unit_price: "10" }], "0", "999").total).toBe("0.00");
    expect(calculateInvoice([{ quantity: "1", unit_price: "10" }], "0", "-5").discount_amount).toBe("0.00");
  });

  it("keeps total = subtotal - discount + tax for many random inputs", () => {
    for (let n = 0; n < 500; n++) {
      const items = Array.from({ length: 1 + (n % 5) }, (_, i) => ({
        quantity: String(((n * 7 + i) % 9) + 1),
        unit_price: (((n * 131 + i * 17) % 100000) / 100).toFixed(2),
      }));
      const tax = String((n % 25) + 0.5);
      const discount = String((n % 40) + 0.25);
      const r = calculateInvoice(items, tax, discount);
      const sum = items.reduce((a, it) => a + Math.round(Number(it.quantity) * Number(it.unit_price) * 100), 0);
      expect(Number(r.subtotal) * 100).toBeCloseTo(sum, 6);
      const expected = Math.round(Number(r.subtotal) * 100) - Math.round(Number(r.discount_amount) * 100) + Math.round(Number(r.tax_amount) * 100);
      expect(Math.round(Number(r.total) * 100)).toBe(expected);
    }
  });
});

describe("minor units", () => {
  it("converts to integer cents for 2-decimal currencies", () => {
    expect(toMinorUnits("49.99", "USD")).toBe(4999);
    expect(toMinorUnits("0.10", "EUR")).toBe(10);
    expect(toMinorUnits("19.99", "USD")).toBe(1999); // 19.99 * 100 is 1998.9999999999998 in floats
    expect(toMinorUnits("1234567.89", "GBP")).toBe(123456789);
  });
  it("handles zero-decimal currencies (JPY)", () => {
    expect(toMinorUnits("1500", "JPY")).toBe(1500);
    expect(fromMinorUnits(1500, "JPY")).toBe("1500");
    expect(() => toMinorUnits("1500.50", "JPY")).toThrow();
  });
  it("round-trips and rejects unsupported currencies", () => {
    expect(fromMinorUnits(4999, "USD")).toBe("49.99");
    expect(() => toMinorUnits("1", "XYZ")).toThrow(/Unsupported currency/);
  });
  it("formats DB money with 2 decimals", () => {
    expect(toDbMoney("12.3")).toBe("12.30");
    expect(toDbMoney(0.1 + 0.2)).toBe("0.30");
  });
});
