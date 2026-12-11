import "server-only";
import { Document, Image, Page, renderToBuffer, StyleSheet, Text, View } from "@react-pdf/renderer";
import { formatMoney } from "@/lib/money";
import { formatDate } from "@/lib/utils";
import { publicEnv } from "@/lib/env";
import { logError } from "@/server/logger";
import type { InvoiceDocument } from "@/server/services/invoice-data";

const styles = StyleSheet.create({
  page: { padding: 44, fontSize: 10, fontFamily: "Helvetica", color: "#0f172a", lineHeight: 1.4 },
  header: { flexDirection: "row", justifyContent: "space-between", marginBottom: 28 },
  logo: { width: 56, height: 56, objectFit: "contain", marginBottom: 8 },
  business: { fontSize: 14, fontWeight: 700, fontFamily: "Helvetica-Bold" },
  muted: { color: "#64748b" },
  title: { fontSize: 22, fontFamily: "Helvetica-Bold", textAlign: "right" },
  badge: { marginTop: 6, alignSelf: "flex-end", paddingVertical: 3, paddingHorizontal: 8, borderRadius: 10, backgroundColor: "#eef2ff", color: "#3b4fbf", fontSize: 9, fontFamily: "Helvetica-Bold" },
  metaRow: { flexDirection: "row", gap: 24, marginBottom: 24 },
  metaBlock: { flex: 1 },
  label: { fontSize: 8, color: "#64748b", textTransform: "uppercase", marginBottom: 3, letterSpacing: 0.6 },
  th: { flexDirection: "row", backgroundColor: "#f1f5f9", paddingVertical: 6, paddingHorizontal: 8, fontSize: 8, color: "#475569", fontFamily: "Helvetica-Bold" },
  tr: { flexDirection: "row", paddingVertical: 7, paddingHorizontal: 8, borderBottomWidth: 1, borderBottomColor: "#e2e8f0" },
  cDesc: { flex: 4 },
  cQty: { flex: 1, textAlign: "right" },
  cPrice: { flex: 1.5, textAlign: "right" },
  cTotal: { flex: 1.5, textAlign: "right" },
  totals: { marginTop: 14, alignSelf: "flex-end", width: 230 },
  totalRow: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 3 },
  grand: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 7, marginTop: 4, borderTopWidth: 1, borderTopColor: "#0f172a", fontFamily: "Helvetica-Bold", fontSize: 12 },
  section: { marginTop: 22 },
  footer: { position: "absolute", bottom: 28, left: 44, right: 44, textAlign: "center", fontSize: 8, color: "#94a3b8" },
});

const STATUS_LABEL: Record<string, string> = { draft: "DRAFT", sent: "SENT", paid: "PAID", overdue: "OVERDUE", cancelled: "CANCELLED" };

function InvoicePdf({ doc, logo }: { doc: InvoiceDocument; logo: { data: Buffer; format: "png" | "jpg" } | null }) {
  const { invoice: inv, business: b, client: c } = doc;
  const money = (v: string) => formatMoney(v, inv.currency);
  return (
    <Document title={`Invoice ${inv.number}`} author={b.name}>
      <Page size="A4" style={styles.page}>
        <View style={styles.header}>
          <View>
            {/* eslint-disable-next-line jsx-a11y/alt-text -- react-pdf Image has no alt prop */}
            {logo && <Image src={{ data: logo.data, format: logo.format }} style={styles.logo} />}
            <Text style={styles.business}>{b.name}</Text>
            {b.address && <Text style={styles.muted}>{b.address}</Text>}
            {b.email && <Text style={styles.muted}>{b.email}</Text>}
            {b.phone && <Text style={styles.muted}>{b.phone}</Text>}
          </View>
          <View>
            <Text style={styles.title}>INVOICE</Text>
            <Text style={[styles.muted, { textAlign: "right" }]}>{inv.number}</Text>
            <Text style={styles.badge}>{STATUS_LABEL[inv.status] ?? inv.status.toUpperCase()}</Text>
          </View>
        </View>

        <View style={styles.metaRow}>
          <View style={styles.metaBlock}>
            <Text style={styles.label}>Billed to</Text>
            <Text style={{ fontFamily: "Helvetica-Bold" }}>{c.name}</Text>
            {c.company && <Text>{c.company}</Text>}
            {c.address && <Text style={styles.muted}>{c.address}</Text>}
            {c.email && <Text style={styles.muted}>{c.email}</Text>}
          </View>
          <View style={styles.metaBlock}>
            <Text style={styles.label}>Issue date</Text>
            <Text>{formatDate(inv.issueDate)}</Text>
            <Text style={[styles.label, { marginTop: 8 }]}>Due date</Text>
            <Text>{formatDate(inv.dueDate)}</Text>
          </View>
          <View style={styles.metaBlock}>
            <Text style={styles.label}>Subject</Text>
            <Text>{inv.title}</Text>
            {doc.project && (
              <>
                <Text style={[styles.label, { marginTop: 8 }]}>Project</Text>
                <Text>{doc.project}</Text>
              </>
            )}
          </View>
        </View>

        {inv.description && <Text style={{ marginBottom: 14 }}>{inv.description}</Text>}

        <View style={styles.th}>
          <Text style={styles.cDesc}>DESCRIPTION</Text>
          <Text style={styles.cQty}>QTY</Text>
          <Text style={styles.cPrice}>UNIT PRICE</Text>
          <Text style={styles.cTotal}>AMOUNT</Text>
        </View>
        {doc.items.map((it, i) => (
          <View key={i} style={styles.tr} wrap={false}>
            <Text style={styles.cDesc}>{it.description}</Text>
            <Text style={styles.cQty}>{Number(it.quantity)}</Text>
            <Text style={styles.cPrice}>{money(it.unitPrice)}</Text>
            <Text style={styles.cTotal}>{money(it.total)}</Text>
          </View>
        ))}

        <View style={styles.totals} wrap={false}>
          <View style={styles.totalRow}>
            <Text style={styles.muted}>Subtotal</Text>
            <Text>{money(inv.subtotal)}</Text>
          </View>
          {Number(inv.discountAmount) > 0 && (
            <View style={styles.totalRow}>
              <Text style={styles.muted}>Discount</Text>
              <Text>-{money(inv.discountAmount)}</Text>
            </View>
          )}
          <View style={styles.totalRow}>
            <Text style={styles.muted}>Tax ({Number(inv.taxRate)}%)</Text>
            <Text>{money(inv.taxAmount)}</Text>
          </View>
          <View style={styles.grand}>
            <Text>Total</Text>
            <Text>{money(inv.total)}</Text>
          </View>
        </View>

        {(b.paymentInstructions || inv.notes) && (
          <View style={styles.section} wrap={false}>
            {b.paymentInstructions && (
              <View style={{ marginBottom: 10 }}>
                <Text style={styles.label}>Payment instructions</Text>
                <Text>{b.paymentInstructions}</Text>
              </View>
            )}
            {inv.notes && (
              <View>
                <Text style={styles.label}>Notes</Text>
                <Text>{inv.notes}</Text>
              </View>
            )}
          </View>
        )}
        <Text style={styles.footer} fixed>
          {b.name} · Invoice {inv.number}
        </Text>
      </Page>
    </Document>
  );
}

/** Only fetch logos from our own Supabase Storage bucket (prevents SSRF via a user-supplied URL). */
async function loadLogo(url: string | null): Promise<{ data: Buffer; format: "png" | "jpg" } | null> {
  if (!url || !publicEnv.supabaseUrl) return null;
  if (!url.startsWith(`${publicEnv.supabaseUrl}/storage/v1/object/public/logos/`)) return null;
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(5000) });
    if (!res.ok) return null;
    const type = res.headers.get("content-type") ?? "";
    // react-pdf supports PNG and JPEG only; WebP logos are skipped in the PDF.
    const format = type.includes("png") ? "png" : type.includes("jpeg") || type.includes("jpg") ? "jpg" : null;
    if (!format) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length > 2 * 1024 * 1024) return null;
    return { data: buf, format };
  } catch (e) {
    logError("pdf.logo", e);
    return null;
  }
}

export async function renderInvoicePdf(doc: InvoiceDocument): Promise<Buffer> {
  const logo = await loadLogo(doc.business.logoUrl);
  return renderToBuffer(<InvoicePdf doc={doc} logo={logo} />);
}

export function pdfResponse(buffer: Buffer, filename: string): Response {
  return new Response(new Uint8Array(buffer), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${filename.replace(/[^A-Za-z0-9._-]/g, "_")}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
