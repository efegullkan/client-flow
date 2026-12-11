import Decimal from "decimal.js";

Decimal.set({ precision: 40, rounding: Decimal.ROUND_HALF_UP });

export const CURRENCIES = ["USD", "EUR", "GBP", "TRY", "CAD", "AUD", "CHF", "JPY"] as const;
export type Currency = (typeof CURRENCIES)[number];

/** ISO 4217 minor-unit exponent (digits after the decimal point). */
const EXPONENTS: Record<Currency, number> = {
  USD: 2,
  EUR: 2,
  GBP: 2,
  TRY: 2,
  CAD: 2,
  AUD: 2,
  CHF: 2,
  JPY: 0,
};

export function isCurrency(value: string): value is Currency {
  return (CURRENCIES as readonly string[]).includes(value);
}

export function currencyExponent(currency: string): number {
  if (!isCurrency(currency)) throw new Error(`Unsupported currency: ${currency}`);
  return EXPONENTS[currency];
}

export type MoneyInput = Decimal.Value;

export function dec(value: MoneyInput | null | undefined): Decimal {
  if (value === null || value === undefined || value === "") return new Decimal(0);
  return new Decimal(value);
}

/** Round to 2 decimals (the precision of NUMERIC(12,2) columns). */
export function round2(value: MoneyInput): Decimal {
  return dec(value).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
}

/** Decimal -> canonical string with two decimals, safe for NUMERIC columns. */
export function toDbMoney(value: MoneyInput): string {
  return round2(value).toFixed(2);
}

/**
 * Convert a major-unit amount (e.g. "49.99") to Stripe integer minor units (4999).
 * Throws if the amount has more precision than the currency allows.
 */
export function toMinorUnits(amount: MoneyInput, currency: string): number {
  const exp = currencyExponent(currency);
  const d = dec(amount);
  const scaled = d.mul(new Decimal(10).pow(exp));
  if (!scaled.isInteger()) {
    throw new Error(`Amount ${d.toString()} has too many decimals for ${currency}`);
  }
  const n = scaled.toNumber();
  if (!Number.isSafeInteger(n)) throw new Error("Amount out of range");
  return n;
}

export function fromMinorUnits(minor: number, currency: string): string {
  const exp = currencyExponent(currency);
  return new Decimal(minor).div(new Decimal(10).pow(exp)).toFixed(exp);
}

export function formatMoney(value: MoneyInput | null | undefined, currency = "USD"): string {
  const n = dec(value).toNumber();
  try {
    return new Intl.NumberFormat("en-US", { style: "currency", currency }).format(n);
  } catch {
    return `${n.toFixed(2)} ${currency}`;
  }
}
