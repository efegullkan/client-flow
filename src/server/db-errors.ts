import "server-only";
import { logError } from "./logger";

interface PgError {
  code?: string;
  message?: string;
  details?: string;
}

/** Map database errors to safe, friendly messages. Raw details are logged, never returned. */
export function friendlyDbError(scope: string, error: PgError | null | undefined, fallback = "Something went wrong. Please try again."): string {
  if (!error) return fallback;
  logError(scope, new Error(`${error.code ?? ""} ${error.message ?? ""}`));
  const msg = error.message ?? "";
  if (error.code === "23503") return "This record is still referenced by other records and cannot be removed.";
  if (error.code === "23505") return "A record with these details already exists.";
  if (error.code === "42501") return "You do not have permission to do that.";
  if (error.code === "23514") return "Some values are not allowed. Please check the form.";
  if (msg.includes("invoice_not_editable")) return "Only draft invoices can be edited.";
  if (msg.includes("invoice_is_final")) return "This invoice is final and can no longer be changed.";
  if (msg.includes("invoice_locked")) return "This invoice can no longer be edited because it has been sent.";
  if (msg.includes("paid_requires_payment_confirmation")) return "An invoice becomes paid only when the payment is confirmed by Stripe.";
  return fallback;
}
