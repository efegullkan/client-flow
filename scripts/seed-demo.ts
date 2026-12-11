/**
 * Creates (or refreshes) a DEMO account with realistic data.
 *
 *   npm run seed -- --email demo@example.com --password "<choose one>"
 *
 * Safety rules:
 *  - Needs NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (from .env.local).
 *  - Only ever writes to the account you name. It never touches other users.
 *  - If the account does not exist it is created and flagged `demo: true`.
 *  - If it exists and already has data, the script refuses. `--reset` wipes and reseeds, but only
 *    for accounts the script itself flagged as demo accounts.
 */
import { config } from "dotenv";
import { createClient } from "@supabase/supabase-js";
import { calculateInvoice } from "../src/lib/invoice-calc";

config({ path: ".env.local" });
config();

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i > -1 ? process.argv[i + 1] : undefined;
}

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
const email = arg("email");
const password = arg("password");
const reset = process.argv.includes("--reset");

if (!url || !key) {
  console.error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY. Create .env.local first (see .env.example).");
  process.exit(1);
}
if (!email) {
  console.error('Usage: npm run seed -- --email demo@example.com --password "your-password" [--reset]');
  process.exit(1);
}

const admin = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

const day = (offset: number) => {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return d.toISOString().slice(0, 10);
};
const monthsAgo = (m: number, dayOfMonth = 12) => {
  const d = new Date();
  d.setUTCMonth(d.getUTCMonth() - m, dayOfMonth);
  d.setUTCHours(10, 0, 0, 0);
  return d.toISOString();
};

async function findUserByEmail(target: string) {
  for (let page = 1; page <= 20; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw error;
    const hit = data.users.find((u) => u.email?.toLowerCase() === target.toLowerCase());
    if (hit) return hit;
    if (data.users.length < 200) return null;
  }
  return null;
}

async function main() {
  let user = await findUserByEmail(email!);
  if (!user) {
    if (!password || password.length < 8) {
      console.error("The account does not exist yet: pass --password (min 8 characters) to create it.");
      process.exit(1);
    }
    const { data, error } = await admin.auth.admin.createUser({
      email: email!,
      password,
      email_confirm: true,
      user_metadata: { full_name: "Demo Owner", demo: true },
    });
    if (error || !data.user) throw error ?? new Error("Could not create user");
    user = data.user;
    console.log(`Created demo user ${email}`);
  }
  const uid = user.id;

  const { count: existing } = await admin.from("clients").select("id", { count: "exact", head: true }).eq("user_id", uid);
  if ((existing ?? 0) > 0) {
    if (!reset) {
      console.error("This account already has data. Nothing was changed. Use --reset to wipe and reseed (demo accounts only).");
      process.exit(1);
    }
    if (user.user_metadata?.demo !== true) {
      console.error("Refusing --reset: this account was not created by the seed script (no demo flag).");
      process.exit(1);
    }
    await admin.from("payments").delete().eq("user_id", uid);
    await admin.from("invoices").delete().eq("user_id", uid); // items cascade
    await admin.from("projects").delete().eq("user_id", uid);
    await admin.from("clients").delete().eq("user_id", uid);
    console.log("Existing demo data removed.");
  }

  await admin
    .from("profiles")
    .update({
      full_name: "Demo Owner",
      company_name: "Northwind Studio",
      company_address: "42 Harbor Street\nPortland, OR 97201",
      phone: "+1 503 555 0100",
      default_currency: "USD",
      invoice_prefix: "INV",
      default_tax_rate: "8.00",
      payment_instructions: "Pay online with the button on the invoice page, or by bank transfer to the account on file.",
    })
    .eq("id", uid);

  const clientRows = [
    { name: "Acme Robotics", email: "billing@acme-robotics.test", company_name: "Acme Robotics Inc.", phone: "+1 415 555 0111", address: "1 Market St\nSan Francisco, CA" },
    { name: "Brightside Bakery", email: "hello@brightside.test", company_name: "Brightside Bakery LLC", phone: "+1 206 555 0122", address: "88 Pine Ave\nSeattle, WA" },
    { name: "Corvid Analytics", email: "finance@corvid.test", company_name: "Corvid Analytics", phone: "+1 312 555 0133", address: "300 W Adams\nChicago, IL" },
    { name: "Delta Fitness", email: "owner@deltafit.test", company_name: "Delta Fitness Co.", phone: null, address: null },
    { name: "Evergreen Legal", email: "accounts@evergreen-legal.test", company_name: "Evergreen Legal Group", phone: "+1 617 555 0155", address: "12 Beacon Hill\nBoston, MA" },
  ].map((c) => ({ ...c, user_id: uid }));
  const { data: clients, error: ce } = await admin.from("clients").insert(clientRows).select("id, name");
  if (ce || !clients) throw ce;
  const cid = Object.fromEntries(clients.map((c) => [c.name, c.id as string]));

  const projectRows = [
    { client: "Acme Robotics", name: "Marketing website redesign", status: "in_progress", start: -60, due: 20, budget: "12000.00" },
    { client: "Acme Robotics", name: "Product demo video", status: "completed", start: -120, due: -70, budget: "4500.00" },
    { client: "Brightside Bakery", name: "Online ordering system", status: "in_progress", start: -30, due: 45, budget: "8000.00" },
    { client: "Corvid Analytics", name: "Brand identity", status: "planning", start: 10, due: 70, budget: "6500.00" },
    { client: "Delta Fitness", name: "Mobile app MVP", status: "on_hold", start: -90, due: 30, budget: "22000.00" },
    { client: "Evergreen Legal", name: "Intranet migration", status: "completed", start: -150, due: -100, budget: "9500.00" },
    { client: "Evergreen Legal", name: "Legacy site archive", status: "cancelled", start: -200, due: -180, budget: "1500.00" },
  ].map((p) => ({ user_id: uid, client_id: cid[p.client]!, name: p.name, status: p.status, start_date: day(p.start), due_date: day(p.due), budget: p.budget, description: `Demo project for ${p.client}.` }));
  const { data: projects, error: pe } = await admin.from("projects").insert(projectRows).select("id, name");
  if (pe || !projects) throw pe;
  const pid = Object.fromEntries(projects.map((p) => [p.name, p.id as string]));

  type Spec = {
    client: string; project?: string; title: string; status: "draft" | "sent" | "paid" | "cancelled";
    issue: number; due: number; tax: string; discount?: string; paidMonthsAgo?: number;
    items: [string, string, string][];
  };
  const specs: Spec[] = [
    { client: "Acme Robotics", project: "Product demo video", title: "Demo video – production", status: "paid", issue: -175, due: -160, tax: "8", paidMonthsAgo: 5, items: [["Scripting & storyboard", "1", "900"], ["Filming (day rate)", "2", "1100"], ["Editing & colour grade", "1", "1400"]] },
    { client: "Evergreen Legal", project: "Intranet migration", title: "Intranet migration – phase 1", status: "paid", issue: -140, due: -125, tax: "8", paidMonthsAgo: 4, items: [["Content audit", "1", "1800"], ["Migration engineering (hrs)", "32", "95"]] },
    { client: "Evergreen Legal", project: "Intranet migration", title: "Intranet migration – phase 2", status: "paid", issue: -110, due: -95, tax: "8", paidMonthsAgo: 3, items: [["Migration engineering (hrs)", "28", "95"], ["Training session", "1", "650"]] },
    { client: "Acme Robotics", project: "Marketing website redesign", title: "Website redesign – deposit", status: "paid", issue: -58, due: -44, tax: "8", paidMonthsAgo: 2, items: [["Design discovery workshop", "1", "2400"], ["UX wireframes", "1", "2100"]] },
    { client: "Brightside Bakery", project: "Online ordering system", title: "Ordering system – milestone 1", status: "paid", issue: -28, due: -14, tax: "8", discount: "100", paidMonthsAgo: 1, items: [["Menu & catalogue setup", "1", "1500"], ["Checkout integration", "1", "2200"]] },
    { client: "Acme Robotics", project: "Marketing website redesign", title: "Website redesign – milestone 2", status: "sent", issue: -5, due: 9, tax: "8", items: [["Front-end build (hrs)", "40", "90"], ["CMS integration", "1", "1800"]] },
    { client: "Corvid Analytics", title: "Brand strategy workshop", status: "sent", issue: -40, due: -10, tax: "8", items: [["Workshop facilitation", "1", "1600"], ["Brand playbook", "1", "1200"]] },
    { client: "Delta Fitness", project: "Mobile app MVP", title: "Mobile app MVP – discovery", status: "sent", issue: -50, due: -20, tax: "0", items: [["Discovery sprint", "1", "3800"]] },
    { client: "Brightside Bakery", project: "Online ordering system", title: "Ordering system – milestone 2", status: "draft", issue: 0, due: 14, tax: "8", items: [["Order dashboard", "1", "2600"], ["SMS notifications", "1", "950"]] },
    { client: "Evergreen Legal", project: "Legacy site archive", title: "Legacy site archive", status: "cancelled", issue: -190, due: -175, tax: "8", items: [["Static archive export", "1", "1500"]] },
  ];

  let seq = 1;
  const paymentRows: Record<string, unknown>[] = [];
  for (const s of specs) {
    const calc = calculateInvoice(s.items.map(([description, quantity, unit_price]) => ({ description, quantity, unit_price })), s.tax, s.discount ?? "0");
    const { data: inv, error } = await admin
      .from("invoices")
      .insert({
        user_id: uid,
        client_id: cid[s.client]!,
        project_id: s.project ? pid[s.project]! : null,
        invoice_number: `INV-${String(seq).padStart(4, "0")}`,
        title: s.title,
        status: s.status,
        issue_date: day(s.issue),
        due_date: day(s.due),
        subtotal: calc.subtotal,
        tax_rate: Number(s.tax).toFixed(2),
        tax_amount: calc.tax_amount,
        discount_amount: calc.discount_amount,
        total: calc.total,
        currency: "USD",
        notes: "Thank you for your business!",
      })
      .select("id")
      .single();
    if (error || !inv) throw error;
    const { error: ie } = await admin.from("invoice_items").insert(
      s.items.map(([description], i) => ({ invoice_id: inv.id, description, quantity: calc.items[i]!.quantity, unit_price: calc.items[i]!.unit_price, total: calc.items[i]!.total, position: i })),
    );
    if (ie) throw ie;
    if (s.status === "paid") {
      paymentRows.push({
        user_id: uid, invoice_id: inv.id, stripe_checkout_session_id: `cs_demo_${seq.toString().padStart(4, "0")}`,
        stripe_payment_intent_id: `pi_demo_${seq.toString().padStart(4, "0")}`, amount: calc.total, currency: "USD", status: "succeeded",
        paid_at: monthsAgo(s.paidMonthsAgo ?? 1),
      });
    }
    seq++;
  }
  const { error: pay } = await admin.from("payments").insert(paymentRows);
  if (pay) throw pay;
  await admin.from("profiles").update({ next_invoice_number: seq }).eq("id", uid);

  console.log(`Seeded ${clients.length} clients, ${projects.length} projects, ${specs.length} invoices and ${paymentRows.length} payments for ${email}.`);
  console.log("Note: demo payment ids (cs_demo_*) are fake and exist only in your database.");
}

main().catch((e) => {
  console.error("Seed failed:", e?.message ?? e);
  process.exit(1);
});
