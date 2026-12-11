import { z } from "zod";
import { optionalEmail, optionalText, requiredText } from "./common";

export const clientSchema = z.object({
  name: requiredText("Name"),
  email: optionalEmail,
  company_name: optionalText(200),
  phone: optionalText(50),
  address: optionalText(500),
  notes: optionalText(2000),
});
export type ClientValues = z.infer<typeof clientSchema>;
