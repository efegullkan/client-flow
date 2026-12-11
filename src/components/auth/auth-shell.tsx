import Link from "next/link";
import { Receipt } from "lucide-react";

export function AuthShell({ title, subtitle, children, footer }: { title: string; subtitle: string; children: React.ReactNode; footer?: React.ReactNode }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-[1fr_1.1fr]">
      <div className="flex flex-col justify-center px-6 py-12 sm:px-12">
        <div className="mx-auto w-full max-w-sm">
          <Link href="/" className="mb-10 flex items-center gap-2 font-semibold">
            <span className="flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
              <Receipt className="size-4" />
            </span>
            ClientFlow
          </Link>
          <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
          <p className="mt-1.5 mb-7 text-sm text-muted-foreground">{subtitle}</p>
          {children}
          {footer && <div className="mt-6 text-center text-sm text-muted-foreground">{footer}</div>}
        </div>
      </div>
      <div className="relative hidden bg-primary lg:block">
        <div className="absolute inset-0 flex flex-col justify-end p-14 text-primary-foreground">
          <p className="max-w-md text-2xl leading-snug font-medium">
            Clients, projects and invoices in one calm workspace — and paid faster with Stripe Checkout.
          </p>
          <ul className="mt-6 space-y-2 text-sm text-primary-foreground/80">
            <li>• Professional PDF invoices and shareable payment links</li>
            <li>• Automatic status updates from verified Stripe webhooks</li>
            <li>• Live revenue dashboard</li>
          </ul>
        </div>
      </div>
    </div>
  );
}
