import type { Metadata } from "next";
import { PageHeader } from "@/components/shared/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { ProjectForm } from "@/components/projects/project-form";
import { listClientOptions } from "@/server/db/clients";
import { validUuid } from "@/server/db/pagination";

export const metadata: Metadata = { title: "New project" };

export default async function NewProjectPage({ searchParams }: { searchParams: Promise<{ client?: string }> }) {
  const sp = await searchParams;
  const clients = await listClientOptions();
  const preset = validUuid(sp.client);
  return (
    <>
      <PageHeader title="New project" description="Create a project and assign it to a client." />
      <Card><CardContent className="p-6"><ProjectForm clients={clients} defaults={preset ? { client_id: preset } : undefined} /></CardContent></Card>
    </>
  );
}
