"use client";

import { useState } from "react";
import { MoreHorizontal, Pencil, Trash2, Eye } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { ConfirmAction } from "@/components/shared/confirm-action";
import { deleteClientAction } from "@/server/actions/clients";
import { deleteProjectAction } from "@/server/actions/projects";

export function EntityRowMenu({ kind, id, name }: { kind: "client" | "project"; id: string; name: string }) {
  const [open, setOpen] = useState(false);
  const base = kind === "client" ? "/clients" : "/projects";
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" aria-label={`Actions for ${name}`}><MoreHorizontal /></Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem asChild><Link href={`${base}/${id}`}><Eye /> View</Link></DropdownMenuItem>
          <DropdownMenuItem asChild><Link href={`${base}/${id}/edit`}><Pencil /> Edit</Link></DropdownMenuItem>
          <DropdownMenuItem destructive onSelect={() => setOpen(true)}><Trash2 /> Delete</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <ConfirmAction
        open={open}
        onOpenChange={setOpen}
        title={`Delete ${name}?`}
        description={kind === "client" ? "A client with projects or invoices cannot be deleted. This cannot be undone." : "The project will be deleted. Its invoices are kept but will no longer be linked to it."}
        confirmLabel={`Delete ${kind}`}
        action={() => (kind === "client" ? deleteClientAction(id) : deleteProjectAction(id))}
        successMessage={kind === "client" ? "Client deleted" : "Project deleted"}
      />
    </>
  );
}
