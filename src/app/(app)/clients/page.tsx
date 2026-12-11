import Link from "next/link";
import type { Metadata } from "next";
import { Plus, Users } from "lucide-react";
import { Card } from "@/components/ui/card";
import { buttonVariants } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { FilterBar } from "@/components/shared/filter-bar";
import { Pagination } from "@/components/shared/pagination";
import { EntityRowMenu } from "@/components/clients/row-delete";
import { listClients } from "@/server/db/clients";
import { parsePage, str } from "@/server/db/pagination";
import { formatDate } from "@/lib/utils";

export const metadata: Metadata = { title: "Clients" };

export default async function ClientsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const params = { q: str(sp.q), sort: str(sp.sort), from: str(sp.from), to: str(sp.to), page: parsePage(sp.page) };
  const result = await listClients(params);
  const filtered = !!(params.q || params.from || params.to);

  return (
    <>
      <PageHeader
        title="Clients"
        description="People and companies you work with."
        actions={<Link href="/clients/new" className={buttonVariants()}><Plus /> Add client</Link>}
      />
      <Card className="overflow-hidden">
        <FilterBar
          placeholder="Search by name, email or company…"
          filters={[{ key: "sort", label: "Newest first", options: [{ value: "oldest", label: "Oldest first" }, { value: "name", label: "Name A–Z" }] }]}
          dateRange={{ fromKey: "from", toKey: "to" }}
        />
        {result.rows.length === 0 ? (
          <EmptyState
            icon={Users}
            title={filtered ? "No clients match your search" : "No clients yet"}
            description={filtered ? "Try a different search term or clear the filters." : "Add your first client to start creating projects and invoices."}
            action={!filtered && <Link href="/clients/new" className={buttonVariants({ size: "sm" })}>Add client</Link>}
          />
        ) : (
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>Name</TableHead>
                <TableHead className="hidden md:table-cell">Email</TableHead>
                <TableHead className="hidden lg:table-cell">Phone</TableHead>
                <TableHead className="hidden sm:table-cell">Added</TableHead>
                <TableHead className="w-12" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {result.rows.map((c) => (
                <TableRow key={c.id}>
                  <TableCell>
                    <Link href={`/clients/${c.id}`} className="font-medium hover:text-primary hover:underline">{c.name}</Link>
                    {c.company_name && <div className="text-xs text-muted-foreground">{c.company_name}</div>}
                  </TableCell>
                  <TableCell className="hidden text-muted-foreground md:table-cell">{c.email ?? "—"}</TableCell>
                  <TableCell className="hidden text-muted-foreground lg:table-cell">{c.phone ?? "—"}</TableCell>
                  <TableCell className="hidden text-muted-foreground sm:table-cell">{formatDate(c.created_at)}</TableCell>
                  <TableCell className="text-right"><EntityRowMenu kind="client" id={c.id} name={c.name} /></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
        <Pagination page={result.page} pageSize={result.pageSize} total={result.total} basePath="/clients" params={{ q: params.q, sort: params.sort, from: params.from, to: params.to }} />
      </Card>
    </>
  );
}
