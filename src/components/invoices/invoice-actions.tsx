"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Bell, Ban, Copy, Download, ExternalLink, Eye, MoreHorizontal, Pencil, Send, Trash2, CopyPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { ConfirmAction } from "@/components/shared/confirm-action";
import type { StoredInvoiceStatus } from "@/lib/invoice-status";
import {
  cancelInvoiceAction,
  deleteInvoiceAction,
  duplicateInvoiceAction,
  markInvoiceSentAction,
  sendReminderAction,
} from "@/server/actions/invoices";

interface Props {
  id: string;
  number: string;
  status: StoredInvoiceStatus;
  token: string;
  /** "menu" = compact kebab menu for tables, "bar" = full button row for detail pages */
  variant?: "menu" | "bar";
  redirectAfterDelete?: string;
}

export function InvoiceActions({ id, number, status, token, variant = "menu", redirectAfterDelete }: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [confirm, setConfirm] = useState<null | "delete" | "cancel">(null);

  const isDraft = status === "draft";
  const isOpen = status === "sent" || status === "overdue";
  const canCancel = isDraft || isOpen;
  const shareable = status !== "draft";

  function publicUrl() {
    return `${window.location.origin}/invoice/${token}`;
  }
  async function copyLink() {
    try {
      await navigator.clipboard.writeText(publicUrl());
      toast.success("Public invoice link copied");
    } catch {
      toast.error("Could not copy the link. Copy it from the address bar of the public page.");
    }
  }
  function run<T extends { message?: string; level?: "success" | "warning" }>(fn: () => Promise<{ ok: true; data: T } | { ok: false; error: string }>, success: string) {
    startTransition(async () => {
      const res = await fn();
      if (!res.ok) return void toast.error(res.error);
      const data = res.data as { message?: string; level?: "success" | "warning"; id?: string } | undefined;
      if (data?.message) (data.level === "warning" ? toast.warning : toast.success)(data.message);
      else toast.success(success);
      router.refresh();
    });
  }
  function duplicate() {
    startTransition(async () => {
      const res = await duplicateInvoiceAction(id);
      if (!res.ok) return void toast.error(res.error);
      toast.success("Invoice duplicated as a new draft");
      router.push(`/invoices/${res.data.id}`);
    });
  }

  const items = (
    <>
      {variant === "menu" && (
        <DropdownMenuItem asChild>
          <Link href={`/invoices/${id}`}><Eye /> View</Link>
        </DropdownMenuItem>
      )}
      {isDraft && (
        <DropdownMenuItem asChild>
          <Link href={`/invoices/${id}/edit`}><Pencil /> Edit</Link>
        </DropdownMenuItem>
      )}
      {isDraft && <DropdownMenuItem onSelect={() => run(() => markInvoiceSentAction(id), "Invoice marked as sent")}><Send /> Mark as sent</DropdownMenuItem>}
      {isOpen && <DropdownMenuItem onSelect={() => run(() => sendReminderAction(id), "Reminder sent")}><Bell /> Send reminder</DropdownMenuItem>}
      <DropdownMenuItem asChild>
        <a href={`/api/invoices/${id}/pdf`}><Download /> Download PDF</a>
      </DropdownMenuItem>
      {shareable && <DropdownMenuItem onSelect={copyLink}><Copy /> Copy public link</DropdownMenuItem>}
      {shareable && (
        <DropdownMenuItem asChild>
          <a href={`/invoice/${token}`} target="_blank" rel="noreferrer"><ExternalLink /> View public page</a>
        </DropdownMenuItem>
      )}
      <DropdownMenuItem onSelect={duplicate}><CopyPlus /> Duplicate</DropdownMenuItem>
      {(canCancel || isDraft) && <DropdownMenuSeparator />}
      {canCancel && <DropdownMenuItem destructive onSelect={() => setConfirm("cancel")}><Ban /> Cancel invoice</DropdownMenuItem>}
      {isDraft && <DropdownMenuItem destructive onSelect={() => setConfirm("delete")}><Trash2 /> Delete draft</DropdownMenuItem>}
    </>
  );

  return (
    <>
      {variant === "menu" ? (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" aria-label={`Actions for ${number}`} disabled={pending}>
              <MoreHorizontal />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">{items}</DropdownMenuContent>
        </DropdownMenu>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          {isDraft && (
            <>
              <Button asChild variant="outline"><Link href={`/invoices/${id}/edit`}><Pencil /> Edit</Link></Button>
              <Button disabled={pending} onClick={() => run(() => markInvoiceSentAction(id), "Invoice marked as sent")}><Send /> Mark as sent</Button>
            </>
          )}
          {isOpen && <Button variant="outline" disabled={pending} onClick={() => run(() => sendReminderAction(id), "Reminder sent")}><Bell /> Send reminder</Button>}
          <Button asChild variant="outline"><a href={`/api/invoices/${id}/pdf`}><Download /> PDF</a></Button>
          {shareable && <Button variant="outline" onClick={copyLink}><Copy /> Copy link</Button>}
          {shareable && <Button asChild variant="outline"><a href={`/invoice/${token}`} target="_blank" rel="noreferrer"><ExternalLink /> Public page</a></Button>}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="icon" aria-label="More actions"><MoreHorizontal /></Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={duplicate}><CopyPlus /> Duplicate</DropdownMenuItem>
              {canCancel && <DropdownMenuItem destructive onSelect={() => setConfirm("cancel")}><Ban /> Cancel invoice</DropdownMenuItem>}
              {isDraft && <DropdownMenuItem destructive onSelect={() => setConfirm("delete")}><Trash2 /> Delete draft</DropdownMenuItem>}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      )}
      <ConfirmAction
        open={confirm === "delete"}
        onOpenChange={(o) => !o && setConfirm(null)}
        title={`Delete ${number}?`}
        description="This permanently deletes the draft and its line items. This cannot be undone."
        confirmLabel="Delete draft"
        action={() => deleteInvoiceAction(id)}
        successMessage="Draft deleted"
        redirectTo={redirectAfterDelete}
      />
      <ConfirmAction
        open={confirm === "cancel"}
        onOpenChange={(o) => !o && setConfirm(null)}
        title={`Cancel ${number}?`}
        description="The invoice will be marked as cancelled and can no longer be paid. This cannot be undone."
        confirmLabel="Cancel invoice"
        action={() => cancelInvoiceAction(id)}
        successMessage="Invoice cancelled"
      />
    </>
  );
}
