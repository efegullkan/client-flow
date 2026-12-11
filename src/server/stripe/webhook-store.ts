import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { paymentReceivedEmail } from "@/server/email/templates";
import { sendEmail } from "@/server/email/send";
import { publicInvoiceUrl } from "@/server/services/invoice-data";
import type { WebhookNotifier, WebhookStore } from "./webhook";

export function createSupabaseWebhookStore(): WebhookStore {
  const admin = createAdminClient();
  return {
    async claimEvent(id, type) {
      const { error } = await admin.from("payment_events").insert({ stripe_event_id: id, event_type: type });
      if (!error) return "new";
      if (error.code !== "23505") throw new Error(`payment_events.insert: ${error.message}`);
      const { data } = await admin.from("payment_events").select("processed_at").eq("stripe_event_id", id).maybeSingle();
      return (data as { processed_at: string | null } | null)?.processed_at ? "duplicate" : "retry";
    },
    async markProcessed(id) {
      const { error } = await admin.from("payment_events").update({ processed_at: new Date().toISOString() }).eq("stripe_event_id", id);
      if (error) throw new Error(`payment_events.update: ${error.message}`);
    },
    async applySuccessfulPayment(a) {
      const { data, error } = await admin.rpc("apply_successful_payment", {
        p_session_id: a.sessionId,
        p_payment_intent: a.paymentIntentId,
        p_invoice_id: a.invoiceId,
        p_amount: a.amount,
        p_currency: a.currency,
        p_paid_at: a.paidAt,
      });
      if (error) throw new Error(error.message);
      const r = data as { outcome: string; user_id: string; invoice_id?: string };
      return { outcome: r.outcome, userId: r.user_id, invoiceId: r.invoice_id };
    },
    async setPaymentStatus(sessionId, status) {
      const { error } = await admin.from("payments").update({ status }).eq("stripe_checkout_session_id", sessionId).eq("status", "pending");
      if (error) throw new Error(`payments.update: ${error.message}`);
    },
  };
}

export function createEmailNotifier(): WebhookNotifier {
  const admin = createAdminClient();
  return {
    async paymentReceived(invoiceId) {
      const { data } = await admin
        .from("invoices")
        .select("invoice_number, title, total, currency, due_date, public_token, status, user_id, clients(name, email)")
        .eq("id", invoiceId)
        .maybeSingle();
      if (!data) return;
      const inv = data as unknown as {
        invoice_number: string;
        title: string;
        total: string;
        currency: string;
        due_date: string;
        public_token: string;
        status: "paid";
        user_id: string;
        clients: { name: string; email: string | null } | null;
      };
      const { data: profile } = await admin.from("profiles").select("company_name, full_name, email").eq("id", inv.user_id).maybeSingle();
      const p = (profile ?? {}) as { company_name?: string; full_name?: string; email?: string };
      const businessName = p.company_name || p.full_name || "Your service provider";
      const d = {
        businessName,
        clientName: inv.clients?.name ?? "there",
        invoiceNumber: inv.invoice_number,
        title: inv.title,
        amount: inv.total,
        currency: inv.currency,
        dueDate: inv.due_date,
        publicUrl: publicInvoiceUrl(inv.public_token),
      };
      if (inv.clients?.email) await sendEmail({ to: inv.clients.email, ...paymentReceivedEmail(d), replyTo: p.email });
    },
  };
}
