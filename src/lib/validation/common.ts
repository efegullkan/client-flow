import { z } from "zod";
import { CURRENCIES } from "@/lib/money";

export const uuid = z.string().uuid("Invalid identifier");
const trimmed = (max: number) => z.string().trim().max(max, `Must be ${max} characters or fewer`);

export const requiredText = (label: string, max = 200) =>
  z.string().trim().min(1, `${label} is required`).max(max, `${label} must be ${max} characters or fewer`);
export const optionalText = (max = 2000) => trimmed(max).optional().or(z.literal(""));
export const optionalEmail = z.string().trim().max(320).email("Enter a valid email address").optional().or(z.literal(""));

/** Money / quantity typed as a string in forms: "12", "12.5", "12.50". */
export const moneyString = (label: string) =>
  z.string().trim().regex(/^\d{1,10}(\.\d{1,2})?$/, `${label} must be a number with up to 2 decimals`);
export const optionalMoneyString = (label: string) => moneyString(label).or(z.literal("")).optional();

export const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Enter a valid date");
export const optionalIsoDate = isoDate.or(z.literal("")).optional();

export const currencySchema = z.enum(CURRENCIES);

export const percentString = z
  .string()
  .trim()
  .regex(/^\d{1,3}(\.\d{1,2})?$/, "Enter a percentage with up to 2 decimals")
  .refine((v) => Number(v) <= 100, "Must be 100 or less");

export function emptyToNull(v: string | undefined | null): string | null {
  const t = v?.trim();
  return t ? t : null;
}
