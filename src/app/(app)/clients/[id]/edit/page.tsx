import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/shared/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { ClientForm } from "@/components/clients/client-form";
import { getClient } from "@/server/db/clients";
import { validUuid } from "@/server/db/pagination";

export const metadata: Metadata = { title: "Edit client" };

export default async function EditClientPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!validUuid(id)) notFound();
  const client = await getClient(id);
  if (!client) notFound();
  return (
    <>
      <PageHeader title={`Edit ${client.name}`} />
      <Card>
        <CardContent className="p-6">
          <ClientForm
            clientId={client.id}
            defaults={{
              name: client.name,
              email: client.email ?? "",
              company_name: client.company_name ?? "",
              phone: client.phone ?? "",
              address: client.address ?? "",
              notes: client.notes ?? "",
            }}
          />
        </CardContent>
      </Card>
    </>
  );
}
