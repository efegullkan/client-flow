import Decimal from "decimal.js";
import { dec, round2, toDbMoney } from "./money";

export interface CalcItemInput {
  description?: string;
  quantity: number | string;
  unit_price: number | string;
}

export interface CalcResult {
  items: { quantity: string; unit_price: string; total: string }[];
  subtotal: string;
  discount_amount: string;
  taxable_amount: string;
  tax_amount: string;
  total: string;
}

/**
 * Single source of truth for invoice maths. Used by the form preview (client)
 * and by the server on every write. Rules:
 *  - line total   = round2(quantity * unit_price)
 *  - subtotal     = sum(line totals)
 *  - discount     = fixed amount, clamped to [0, subtotal]
 *  - tax          = round2((subtotal - discount) * tax_rate / 100)
 *  - total        = subtotal - discount + tax
 */
export function calculateInvoice(
  items: CalcItemInput[],
  taxRate: number | string,
  discountAmount: number | string,
): CalcResult {
  const lines = items.map((it) => {
    const q = dec(it.quantity);
    const p = dec(it.unit_price);
    const total = round2(q.mul(p));
    return { quantity: q.toFixed(2), unit_price: round2(p).toFixed(2), total };
  });
  const subtotal = lines.reduce((acc, l) => acc.plus(l.total), new Decimal(0));
  let discount = round2(dec(discountAmount));
  if (discount.isNegative()) discount = new Decimal(0);
  if (discount.greaterThan(subtotal)) discount = subtotal;
  const taxable = subtotal.minus(discount);
  const rate = dec(taxRate);
  const tax = round2(taxable.mul(rate).div(100));
  const total = taxable.plus(tax);
  return {
    items: lines.map((l) => ({ quantity: l.quantity, unit_price: l.unit_price, total: toDbMoney(l.total) })),
    subtotal: toDbMoney(subtotal),
    discount_amount: toDbMoney(discount),
    taxable_amount: toDbMoney(taxable),
    tax_amount: toDbMoney(tax),
    total: toDbMoney(total),
  };
}
