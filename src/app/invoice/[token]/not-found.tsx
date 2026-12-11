import { FileQuestion } from "lucide-react";

export default function InvoiceNotFound() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center px-6 text-center">
      <div className="mb-4 flex size-12 items-center justify-center rounded-full bg-muted text-muted-foreground"><FileQuestion className="size-6" /></div>
      <h1 className="text-lg font-semibold">Invoice not found</h1>
      <p className="mt-1 max-w-sm text-sm text-muted-foreground">This link is invalid or the invoice is no longer available. Please contact the sender for a new link.</p>
    </div>
  );
}
