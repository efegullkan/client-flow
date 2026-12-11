import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/shared/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { ProjectForm } from "@/components/projects/project-form";
import { getProject } from "@/server/db/projects";
import { listClientOptions } from "@/server/db/clients";
import { validUuid } from "@/server/db/pagination";

export const metadata: Metadata = { title: "Edit project" };

export default async function EditProjectPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!validUuid(id)) notFound();
  const [project, clients] = await Promise.all([getProject(id), listClientOptions()]);
  if (!project) notFound();
  return (
    <>
      <PageHeader title={`Edit ${project.name}`} />
      <Card>
        <CardContent className="p-6">
          <ProjectForm
            projectId={project.id}
            clients={clients}
            defaults={{
              client_id: project.client_id,
              name: project.name,
              description: project.description ?? "",
              status: project.status,
              start_date: project.start_date ?? "",
              due_date: project.due_date ?? "",
              budget: project.budget ?? "",
            }}
          />
        </CardContent>
      </Card>
    </>
  );
}
