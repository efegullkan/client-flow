import { NextResponse } from "next/server";
import { getPublicInvoice } from "@/server/services/public-invoice";
import { pdfResponse, renderInvoicePdf } from "@/server/pdf/invoice-pdf";
import { logError } from "@/server/logger";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  try {
    const invoice = await getPublicInvoice(token);
    if (!invoice) return NextResponse.json({ error: "Not found" }, { status: 404 });
    const buffer = await renderInvoicePdf(invoice.document);
    return pdfResponse(buffer, `${invoice.document.invoice.number}.pdf`);
  } catch (e) {
    logError("pdf.public", e);
    return NextResponse.json({ error: "The PDF could not be generated. Please try again." }, { status: 500 });
  }
}
