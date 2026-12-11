import Link from "next/link";
import { Receipt } from "lucide-react";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { InvoiceStatusBadge } from "@/components/shared/status-badge";
import { EmptyState } from "@/components/shared/empty-state";
import { buttonVariants } from "@/components/ui/button";
import { effectiveStatus } from "@/lib/invoice-status";
import { formatMoney } from "@/lib/money";
import { formatDate } from "@/lib/utils";
import type { Invoice } from "@/types/domain";
import { InvoiceActions } from "./invoice-actions";

export function InvoiceTable({ invoices, showClient = true, emptyTitle = "No invoices yet", emptyText = "Create your first invoice to start getting paid." }: { invoices: Invoice[]; showClient?: boolean; emptyTitle?: string; emptyText?: string }) {
  if (invoices.length === 0) {
    return (
      <EmptyState
        icon={Receipt}
        title={emptyTitle}
        description={emptyText}
        action={<Link href="/invoices/new" className={buttonVariants({ size: "sm" })}>Create invoice</Link>}
      />
    );
  }
  return (
    <Table>
      <TableHeader>
        <TableRow className="hover:bg-transparent">
          <TableHead>Invoice</TableHead>
          {showClient && <TableHead>Client</TableHead>}
          <TableHead className="text-right">Amount</TableHead>
          <TableHead>Due date</TableHead>
          <TableHead>Status</TableHead>
          <TableHead className="w-12" />
        </TableRow>
      </TableHeader>
      <TableBody>
        {invoices.map((inv) => (
          <TableRow key={inv.id}>
            <TableCell>
              <Link href={`/invoices/${inv.id}`} className="font-medium hover:text-primary hover:underline">{inv.invoice_number}</Link>
              <div className="max-w-56 truncate text-xs text-muted-foreground">{inv.title}</div>
            </TableCell>
            {showClient && <TableCell>{inv.clients?.name ?? "—"}</TableCell>}
            <TableCell className="text-right font-medium tabular-nums">{formatMoney(inv.total, inv.currency)}</TableCell>
            <TableCell className="whitespace-nowrap text-muted-foreground">{formatDate(inv.due_date)}</TableCell>
            <TableCell><InvoiceStatusBadge status={effectiveStatus(inv.status, inv.due_date)} /></TableCell>
            <TableCell className="text-right"><InvoiceActions id={inv.id} number={inv.invoice_number} status={inv.status} token={inv.public_token} /></TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
