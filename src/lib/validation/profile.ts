import { z } from "zod";
import { currencySchema, optionalText, percentString } from "./common";

export const profileSchema = z.object({
  full_name: z.string().trim().min(1, "Name is required").max(120),
  company_name: optionalText(200),
  company_address: optionalText(500),
  phone: optionalText(50),
  default_currency: currencySchema,
  invoice_prefix: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9-]{1,12}$/, "Use 1–12 letters, numbers or dashes"),
  default_tax_rate: percentString,
  payment_instructions: optionalText(1000),
});
export type ProfileValues = z.infer<typeof profileSchema>;

export const LOGO_MAX_BYTES = 2 * 1024 * 1024;
export const LOGO_TYPES = ["image/png", "image/jpeg", "image/webp"] as const;
