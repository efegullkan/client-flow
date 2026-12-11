import Link from "next/link";
import type { Metadata } from "next";
import { AuthShell } from "@/components/auth/auth-shell";
import { ResetForm } from "@/components/auth/reset-form";
import { getUser } from "@/server/auth";

export const metadata: Metadata = { title: "Choose a new password" };

export default async function ResetPasswordPage() {
  const user = await getUser().catch(() => null);
  return (
    <AuthShell title="Choose a new password" subtitle="Pick a strong password you have not used before.">
      {user ? (
        <ResetForm />
      ) : (
        <p className="text-sm text-muted-foreground">
          This reset link is invalid or has expired.{" "}
          <Link href="/forgot-password" className="font-medium text-primary hover:underline">
            Request a new one
          </Link>
          .
        </p>
      )}
    </AuthShell>
  );
}
