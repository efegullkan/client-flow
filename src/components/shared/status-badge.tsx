import { Badge } from "@/components/ui/badge";
import type { InvoiceStatus } from "@/lib/invoice-status";
import type { PaymentStatus, ProjectStatus } from "@/types/domain";

const INVOICE: Record<InvoiceStatus, { label: string; variant: "neutral" | "info" | "success" | "danger" | "warning" }> = {
  draft: { label: "Draft", variant: "neutral" },
  sent: { label: "Sent", variant: "info" },
  paid: { label: "Paid", variant: "success" },
  overdue: { label: "Overdue", variant: "danger" },
  cancelled: { label: "Cancelled", variant: "neutral" },
};
export function InvoiceStatusBadge({ status }: { status: InvoiceStatus }) {
  const s = INVOICE[status];
  return <Badge variant={s.variant}>{s.label}</Badge>;
}

export const PROJECT_STATUS_LABELS: Record<ProjectStatus, string> = {
  planning: "Planning",
  in_progress: "In progress",
  on_hold: "On hold",
  completed: "Completed",
  cancelled: "Cancelled",
};
const PROJECT_VARIANT: Record<ProjectStatus, "neutral" | "info" | "success" | "warning" | "purple"> = {
  planning: "purple",
  in_progress: "info",
  on_hold: "warning",
  completed: "success",
  cancelled: "neutral",
};
export function ProjectStatusBadge({ status }: { status: ProjectStatus }) {
  return <Badge variant={PROJECT_VARIANT[status]}>{PROJECT_STATUS_LABELS[status]}</Badge>;
}

export const PAYMENT_STATUS_LABELS: Record<PaymentStatus, string> = {
  pending: "Pending",
  succeeded: "Succeeded",
  failed: "Failed",
  expired: "Expired",
  refunded: "Refunded",
};
const PAYMENT_VARIANT: Record<PaymentStatus, "warning" | "success" | "danger" | "neutral"> = {
  pending: "warning",
  succeeded: "success",
  failed: "danger",
  expired: "neutral",
  refunded: "neutral",
};
export function PaymentStatusBadge({ status }: { status: PaymentStatus }) {
  return <Badge variant={PAYMENT_VARIANT[status]}>{PAYMENT_STATUS_LABELS[status]}</Badge>;
}
