export const INVOICE_STATUSES = ["draft", "sent", "paid", "overdue", "cancelled"] as const;
/** Statuses persisted in the database. "overdue" is derived (see effectiveStatus). */
export type StoredInvoiceStatus = "draft" | "sent" | "paid" | "overdue" | "cancelled";
export type InvoiceStatus = (typeof INVOICE_STATUSES)[number];

/** Allowed stored-status transitions. "paid" is reachable only via a verified webhook. */
const TRANSITIONS: Record<StoredInvoiceStatus, StoredInvoiceStatus[]> = {
  draft: ["sent", "cancelled"],
  sent: ["paid", "cancelled", "overdue"],
  overdue: ["paid", "cancelled", "sent"],
  paid: [],
  cancelled: [],
};

export type TransitionActor = "user" | "stripe_webhook" | "system";

export function canTransition(from: StoredInvoiceStatus, to: StoredInvoiceStatus, actor: TransitionActor): boolean {
  if (to === "paid" && actor !== "stripe_webhook") return false;
  return TRANSITIONS[from].includes(to);
}

export function todayUTC(): string {
  return new Date().toISOString().slice(0, 10);
}

/** Status shown to users: a sent invoice past its due date is overdue. */
export function effectiveStatus(
  status: StoredInvoiceStatus,
  dueDate: string,
  today: string = todayUTC(),
): InvoiceStatus {
  if ((status === "sent" || status === "overdue") && dueDate < today) return "overdue";
  if (status === "overdue" && dueDate >= today) return "sent";
  return status;
}

export function isEditable(status: StoredInvoiceStatus): boolean {
  return status === "draft";
}

/** Can a customer pay this invoice right now? */
export function isPayable(status: StoredInvoiceStatus, total: string | number): boolean {
  return (status === "sent" || status === "overdue") && Number(total) > 0;
}
