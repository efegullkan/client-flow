import type { Metadata } from "next";
import { PageHeader } from "@/components/shared/page-header";
import { SettingsForm } from "@/components/settings/settings-form";
import { getProfile, requireUser } from "@/server/auth";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  const { user } = await requireUser();
  const p = await getProfile();
  return (
    <>
      <PageHeader title="Settings" description="Manage your profile, company details and invoice defaults." />
      <SettingsForm
        email={user.email ?? p.email ?? ""}
        logoUrl={p.company_logo}
        defaults={{
          full_name: p.full_name ?? "",
          company_name: p.company_name ?? "",
          company_address: p.company_address ?? "",
          phone: p.phone ?? "",
          default_currency: p.default_currency,
          invoice_prefix: p.invoice_prefix,
          default_tax_rate: Number(p.default_tax_rate).toFixed(2),
          payment_instructions: p.payment_instructions ?? "",
        }}
      />
    </>
  );
}
