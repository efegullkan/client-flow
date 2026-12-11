import Link from "next/link";
import type { Metadata } from "next";
import { AuthShell } from "@/components/auth/auth-shell";
import { LoginForm } from "@/components/auth/login-form";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; expired?: string; error?: string }> }) {
  const sp = await searchParams;
  const notice =
    sp.error === "config"
      ? "Supabase is not configured yet. Copy .env.example to .env.local and follow the README setup guide."
      : sp.error === "link"
        ? "That link is invalid or has expired. Please try again."
        : sp.expired
          ? "Your session has expired. Please sign in again."
          : undefined;
  return (
    <AuthShell
      title="Sign in to ClientFlow"
      subtitle="Welcome back. Enter your details to continue."
      footer={
        <>
          New here?{" "}
          <Link href="/register" className="font-medium text-primary hover:underline">
            Create an account
          </Link>
        </>
      }
    >
      <LoginForm next={sp.next} notice={notice} />
    </AuthShell>
  );
}
