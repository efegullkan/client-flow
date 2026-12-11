"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Pencil, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { ConfirmAction } from "@/components/shared/confirm-action";
import { PROJECT_STATUS_LABELS } from "@/components/shared/status-badge";
import { PROJECT_STATUSES } from "@/lib/validation/project";
import { deleteProjectAction, updateProjectStatusAction } from "@/server/actions/projects";
import type { ProjectStatus } from "@/types/domain";

export function ProjectActions({ id, name, status }: { id: string; name: string; status: ProjectStatus }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  return (
    <>
      <div className="w-40">
        <Select
          aria-label="Change status"
          value={status}
          disabled={pending}
          onChange={(e) => {
            const next = e.target.value;
            startTransition(async () => {
              const res = await updateProjectStatusAction(id, next);
              if (!res.ok) return void toast.error(res.error);
              toast.success("Status updated");
              router.refresh();
            });
          }}
        >
          {PROJECT_STATUSES.map((s) => <option key={s} value={s}>{PROJECT_STATUS_LABELS[s]}</option>)}
        </Select>
      </div>
      <Button asChild variant="outline"><Link href={`/projects/${id}/edit`}><Pencil /> Edit</Link></Button>
      <Button variant="outline" className="text-destructive hover:text-destructive" onClick={() => setOpen(true)}><Trash2 /> Delete</Button>
      <ConfirmAction
        open={open}
        onOpenChange={setOpen}
        title={`Delete ${name}?`}
        description="The project will be deleted. Its invoices are kept but will no longer be linked to it. This cannot be undone."
        confirmLabel="Delete project"
        action={() => deleteProjectAction(id)}
        successMessage="Project deleted"
        redirectTo="/projects"
      />
    </>
  );
}
