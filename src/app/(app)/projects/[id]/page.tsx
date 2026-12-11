import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Plus } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { buttonVariants } from "@/components/ui/button";
import { PageHeader } from "@/components/shared/page-header";
import { ProjectStatusBadge } from "@/components/shared/status-badge";
import { InvoiceTable } from "@/components/invoices/invoice-table";
import { ProjectActions } from "@/components/projects/project-actions";
import { getProject } from "@/server/db/projects";
import { listInvoicesForProject } from "@/server/db/invoices";
import { validUuid } from "@/server/db/pagination";
import { getProfile } from "@/server/auth";
import { formatMoney } from "@/lib/money";
import { formatDate } from "@/lib/utils";

export const metadata: Metadata = { title: "Project" };

function Info({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs font-medium text-muted-foreground uppercase">{label}</dt>
      <dd className="mt-1 text-sm">{children}</dd>
    </div>
  );
}

export default async function ProjectDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!validUuid(id)) notFound();
  const project = await getProject(id);
  if (!project) notFound();
  const [invoices, profile] = await Promise.all([listInvoicesForProject(id), getProfile()]);
  return (
    <>
      <PageHeader title={project.name} description={project.clients ? `Client: ${project.clients.name}` : undefined} actions={<ProjectActions id={id} name={project.name} status={project.status} />} />
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="h-fit">
          <CardHeader><CardTitle>Details</CardTitle></CardHeader>
          <CardContent>
            <dl className="grid gap-4">
              <Info label="Status"><ProjectStatusBadge status={project.status} /></Info>
              <Info label="Client">{project.clients ? <Link href={`/clients/${project.clients.id}`} className="text-primary hover:underline">{project.clients.name}</Link> : "—"}</Info>
              <Info label="Budget">{project.budget ? formatMoney(project.budget, profile.default_currency) : "—"}</Info>
              <Info label="Start date">{formatDate(project.start_date)}</Info>
              <Info label="Due date">{formatDate(project.due_date)}</Info>
              {project.description && <Info label="Description"><span className="whitespace-pre-line">{project.description}</span></Info>}
            </dl>
          </CardContent>
        </Card>
        <Card className="overflow-hidden lg:col-span-2">
          <CardHeader className="flex-row items-center justify-between">
            <CardTitle>Invoices ({invoices.length})</CardTitle>
            <Link href={`/invoices/new?client=${project.client_id}&project=${project.id}`} className={buttonVariants({ variant: "outline", size: "sm" })}><Plus /> New invoice</Link>
          </CardHeader>
          <InvoiceTable invoices={invoices} emptyTitle="No invoices for this project" emptyText="Invoices linked to this project will appear here." />
        </Card>
      </div>
    </>
  );
}
