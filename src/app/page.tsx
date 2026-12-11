import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, CreditCard, FileText, LineChart, Receipt, ShieldCheck, Users } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { getUser } from "@/server/auth";
import { cn } from "@/lib/utils";

const FEATURES = [
  { icon: Users, title: "Clients & projects", text: "Keep every client, project and budget organised in one place." },
  { icon: FileText, title: "Professional invoices", text: "Multi-line invoices with tax, discounts and branded PDF downloads." },
  { icon: CreditCard, title: "Get paid online", text: "Share a secure link. Clients pay with Stripe Checkout, no account needed." },
  { icon: LineChart, title: "Live dashboard", text: "Revenue, overdue invoices and activity computed from your real data." },
  { icon: ShieldCheck, title: "Private by design", text: "Row Level Security isolates every account. Webhooks confirm every payment." },
];

export default async function HomePage() {
  const user = await getUser().catch(() => null);
  if (user) redirect("/dashboard");
  return (
    <div className="min-h-screen">
      <header className="mx-auto flex h-16 max-w-6xl items-center justify-between px-6">
        <span className="flex items-center gap-2 font-semibold">
          <span className="flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <Receipt className="size-4" />
          </span>
          ClientFlow
        </span>
        <nav className="flex items-center gap-2">
          <Link href="/login" className={buttonVariants({ variant: "ghost" })}>Sign in</Link>
          <Link href="/register" className={buttonVariants()}>Get started</Link>
        </nav>
      </header>
      <main className="mx-auto max-w-6xl px-6 pt-16 pb-24">
        <div className="max-w-2xl">
          <p className="mb-3 text-sm font-medium text-primary">Client management &amp; invoicing</p>
          <h1 className="text-4xl font-semibold tracking-tight text-balance sm:text-5xl">Run your client work and get paid, in one place.</h1>
          <p className="mt-5 text-lg text-muted-foreground">
            ClientFlow helps freelancers and small agencies manage clients and projects, send professional invoices and collect payments with Stripe.
          </p>
          <div className="mt-8 flex gap-3">
            <Link href="/register" className={cn(buttonVariants({ size: "lg" }))}>Create free account <ArrowRight /></Link>
            <Link href="/login" className={cn(buttonVariants({ size: "lg", variant: "outline" }))}>Sign in</Link>
          </div>
        </div>
        <div className="mt-20 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map(({ icon: Icon, title, text }) => (
            <div key={title} className="rounded-xl border bg-card p-5 shadow-xs">
              <div className="mb-3 flex size-9 items-center justify-center rounded-lg bg-primary/10 text-primary"><Icon className="size-4" /></div>
              <h3 className="text-sm font-semibold">{title}</h3>
              <p className="mt-1 text-sm text-muted-foreground">{text}</p>
            </div>
          ))}
        </div>
        <p className="mt-16 text-xs text-muted-foreground">Portfolio project. Payments run in Stripe Test Mode.</p>
      </main>
    </div>
  );
}
