import Link from "next/link";
import type { Metadata } from "next";
import { FolderKanban, Plus } from "lucide-react";
import { Card } from "@/components/ui/card";
import { buttonVariants } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { FilterBar } from "@/components/shared/filter-bar";
import { Pagination } from "@/components/shared/pagination";
import { ProjectStatusBadge, PROJECT_STATUS_LABELS } from "@/components/shared/status-badge";
import { EntityRowMenu } from "@/components/clients/row-delete";
import { listProjects } from "@/server/db/projects";
import { listClientOptions } from "@/server/db/clients";
import { parsePage, str } from "@/server/db/pagination";
import { PROJECT_STATUSES } from "@/lib/validation/project";
import { formatDate } from "@/lib/utils";
import { formatMoney } from "@/lib/money";
import { getProfile } from "@/server/auth";

export const metadata: Metadata = { title: "Projects" };

export default async function ProjectsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const params = { q: str(sp.q), status: str(sp.status), client: str(sp.client), from: str(sp.from), to: str(sp.to), page: parsePage(sp.page) };
  const [result, clients, profile] = await Promise.all([listProjects(params), listClientOptions(), getProfile()]);
  const filtered = !!(params.q || params.status || params.client || params.from || params.to);

  return (
    <>
      <PageHeader title="Projects" description="Track work across your clients." actions={<Link href="/projects/new" className={buttonVariants()}><Plus /> Create project</Link>} />
      <Card className="overflow-hidden">
        <FilterBar
          placeholder="Search projects…"
          filters={[
            { key: "status", label: "All statuses", options: PROJECT_STATUSES.map((s) => ({ value: s, label: PROJECT_STATUS_LABELS[s] })) },
            { key: "client", label: "All clients", options: clients.map((c) => ({ value: c.id, label: c.name })) },
          ]}
          dateRange={{ fromKey: "from", toKey: "to" }}
        />
        {result.rows.length === 0 ? (
          <EmptyState
            icon={FolderKanban}
            title={filtered ? "No projects match your filters" : "No projects yet"}
            description={filtered ? "Try changing or clearing the filters. The date range filters by due date." : "Create a project to organise work and link invoices to it."}
            action={!filtered && <Link href="/projects/new" className={buttonVariants({ size: "sm" })}>Create project</Link>}
          />
        ) : (
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>Project</TableHead>
                <TableHead className="hidden sm:table-cell">Client</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="hidden md:table-cell">Due</TableHead>
                <TableHead className="hidden text-right lg:table-cell">Budget</TableHead>
                <TableHead className="w-12" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {result.rows.map((p) => (
                <TableRow key={p.id}>
                  <TableCell><Link href={`/projects/${p.id}`} className="font-medium hover:text-primary hover:underline">{p.name}</Link></TableCell>
                  <TableCell className="hidden text-muted-foreground sm:table-cell">{p.clients?.name ?? "—"}</TableCell>
                  <TableCell><ProjectStatusBadge status={p.status} /></TableCell>
                  <TableCell className="hidden text-muted-foreground md:table-cell">{formatDate(p.due_date)}</TableCell>
                  <TableCell className="hidden text-right tabular-nums lg:table-cell">{p.budget ? formatMoney(p.budget, profile.default_currency) : "—"}</TableCell>
                  <TableCell className="text-right"><EntityRowMenu kind="project" id={p.id} name={p.name} /></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
        <Pagination page={result.page} pageSize={result.pageSize} total={result.total} basePath="/projects" params={{ q: params.q, status: params.status, client: params.client, from: params.from, to: params.to }} />
      </Card>
    </>
  );
}
