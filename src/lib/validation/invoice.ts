import { z } from "zod";
import {
  currencySchema,
  isoDate,
  moneyString,
  optionalMoneyString,
  optionalText,
  percentString,
  requiredText,
  uuid,
} from "./common";

export const invoiceItemSchema = z.object({
  description: requiredText("Description", 500),
  quantity: moneyString("Quantity").refine((v) => Number(v) > 0, "Quantity must be greater than 0"),
  unit_price: moneyString("Unit price"),
});

export const invoiceSchema = z
  .object({
    client_id: uuid.or(z.literal("")).refine((v) => v !== "", "Select a client"),
    project_id: uuid.or(z.literal("")).optional(),
    title: requiredText("Title"),
    description: optionalText(2000),
    issue_date: isoDate,
    due_date: isoDate,
    currency: currencySchema,
    tax_rate: percentString,
    discount_amount: optionalMoneyString("Discount"),
    notes: optionalText(2000),
    items: z.array(invoiceItemSchema).min(1, "Add at least one line item").max(100, "Too many line items"),
  })
  .refine((v) => v.due_date >= v.issue_date, { path: ["due_date"], message: "Due date must be on or after the issue date" });

export type InvoiceValues = z.infer<typeof invoiceSchema>;
export type InvoiceItemValues = z.infer<typeof invoiceItemSchema>;
