"use client";

import { useState } from "react";
import Link from "next/link";
import { Pencil, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmAction } from "@/components/shared/confirm-action";
import { deleteClientAction } from "@/server/actions/clients";

export function ClientActions({ id, name, hasRecords }: { id: string; name: string; hasRecords: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button asChild variant="outline"><Link href={`/clients/${id}/edit`}><Pencil /> Edit</Link></Button>
      <Button variant="outline" className="text-destructive hover:text-destructive" onClick={() => setOpen(true)}><Trash2 /> Delete</Button>
      <ConfirmAction
        open={open}
        onOpenChange={setOpen}
        title={`Delete ${name}?`}
        description={hasRecords ? "This client still has projects or invoices, so it cannot be deleted. Remove or reassign them first." : "This permanently deletes the client. This cannot be undone."}
        confirmLabel="Delete client"
        action={() => deleteClientAction(id)}
        successMessage="Client deleted"
        redirectTo="/clients"
      />
    </>
  );
}
