import { NextResponse } from "next/server";
import { getProfile, getUser } from "@/server/auth";
import { createClient } from "@/lib/supabase/server";
import { effectiveStatus } from "@/lib/invoice-status";
import { uuid } from "@/lib/validation/common";
import { buildDocument } from "@/server/services/invoice-data";
import { loadInvoiceWithRelations } from "@/server/services/invoice-service";
import { pdfResponse, renderInvoicePdf } from "@/server/pdf/invoice-pdf";
import { logError } from "@/server/logger";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!uuid.safeParse(id).success) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const user = await getUser().catch(() => null);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const supabase = await createClient();
    const loaded = await loadInvoiceWithRelations(supabase, id); // RLS: only the owner's invoice is visible
    if (!loaded || !loaded.invoice.clients) return NextResponse.json({ error: "Not found" }, { status: 404 });
    const profile = await getProfile();
    const { invoice, items } = loaded;
    const doc = buildDocument({
      invoice,
      effectiveStatus: effectiveStatus(invoice.status, invoice.due_date),
      profile,
      client: invoice.clients!,
      projectName: invoice.projects?.name ?? null,
      items,
    });
    const buffer = await renderInvoicePdf(doc);
    return pdfResponse(buffer, `${invoice.invoice_number}.pdf`);
  } catch (e) {
    logError("pdf.generate", e);
    return NextResponse.json({ error: "The PDF could not be generated. Please try again." }, { status: 500 });
  }
}
