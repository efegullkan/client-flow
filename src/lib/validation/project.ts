import { z } from "zod";
import { optionalIsoDate, optionalMoneyString, optionalText, requiredText, uuid } from "./common";

export const PROJECT_STATUSES = ["planning", "in_progress", "on_hold", "completed", "cancelled"] as const;

export const projectSchema = z
  .object({
    client_id: uuid.or(z.literal("")).refine((v) => v !== "", "Select a client"),
    name: requiredText("Project name"),
    description: optionalText(2000),
    status: z.enum(PROJECT_STATUSES),
    start_date: optionalIsoDate,
    due_date: optionalIsoDate,
    budget: optionalMoneyString("Budget"),
  })
  .refine((v) => !v.start_date || !v.due_date || v.due_date >= v.start_date, {
    path: ["due_date"],
    message: "Due date must be on or after the start date",
  });
export type ProjectValues = z.infer<typeof projectSchema>;
