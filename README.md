<div align="center">

<img src="docs/assets/banner.svg" alt="ClientFlow – client management, invoicing and Stripe payments" width="100%" />

<br/>

**Manage clients and projects, send professional invoices, and get paid online with Stripe Checkout.**

[![Next.js](https://img.shields.io/badge/Next.js-16-000000?logo=nextdotjs&logoColor=white)](https://nextjs.org)
[![React](https://img.shields.io/badge/React-19-149ECA?logo=react&logoColor=white)](https://react.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Supabase](https://img.shields.io/badge/Supabase-Postgres%20%2B%20RLS-3ECF8E?logo=supabase&logoColor=white)](https://supabase.com)
[![Stripe](https://img.shields.io/badge/Stripe-Checkout%20%2B%20Webhooks-635BFF?logo=stripe&logoColor=white)](https://stripe.com)
[![Tailwind](https://img.shields.io/badge/Tailwind-4-06B6D4?logo=tailwindcss&logoColor=white)](https://tailwindcss.com)
[![Tests](https://img.shields.io/badge/tests-66%20unit%20%2B%2062%20SQL-brightgreen)](#testing)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

</div>

<p align="center">
  <img src="docs/assets/demo.gif" alt="ClientFlow product tour: dashboard, invoices, invoice form, public invoice page, payment history" width="860" />
</p>

> **Portfolio project.** ClientFlow demonstrates a complete, real-world full-stack build: auth, relational data with Row Level Security,
> money-safe invoicing, PDF generation, Stripe payments with verified webhooks, transactional email and a tested codebase.
> Payments run in Stripe **Test Mode** on a single Stripe account. There is no Stripe Connect, marketplace or subscription billing.
> Real-world use would require the business owner to connect their own eligible Stripe account.

---

## Table of contents

[Features](#-features) · [Payment flow](#-payment-flow) · [Screenshots](#-screenshots) · [Tech stack](#-tech-stack) · [Architecture](#-architecture) ·
[Database](#-database) · [Security](#-authentication-and-security) · [Setup](#-setup) · [Testing](#-testing) · [Deployment](#-deployment) · [Limitations](#-known-limitations)

## ✨ Features

| | |
|---|---|
| 🔐 **Authentication** | Register, sign in/out, forgot and reset password, persistent sessions, protected routes, expired-session handling (Supabase Auth) |
| 👥 **Clients** | CRUD, search, sort, date filter; detail page with projects, invoices and payment history; deletion blocked while records exist |
| 📁 **Projects** | CRUD, five statuses, budget and dates, search + status/client/due-date filters, linked invoices |
| 🧾 **Invoices** | Multiple line items, tax %, discount, 8 currencies, due dates, notes. Edit/delete drafts, duplicate, mark as sent, remind, cancel, public link, PDF |
| 📄 **PDF** | Server-generated invoice PDF with logo, company and client details, items, totals, payment instructions and status |
| 🌐 **Public portal** | `/invoice/<token>` – no account needed, client-facing data only, PDF download, **Pay now** |
| 💳 **Stripe** | Checkout Session built from database amounts, signed webhook, idempotent processing, expired/failed handling, payment history |
| ✉️ **Email (Resend)** | Invoice sent, payment received, reminder. Safe dev mode, errors reported in the UI instead of silently ignored |
| 📊 **Dashboard** | Revenue, paid/pending/overdue invoices, clients, active projects, 12-month chart, recent invoices and activity – all from SQL |
| ⚙️ **Settings** | Profile, company details, logo upload (Supabase Storage), default currency, invoice prefix, default tax, payment instructions |
| 📱 **UX** | Collapsible sidebar, mobile drawer, notifications, skeletons, empty states, toasts, confirm dialogs, error boundaries, server-side pagination |

## 🔄 Payment flow

<p align="center"><img src="docs/assets/payment-flow.svg" alt="Public link → Stripe Checkout → signed webhook → invoice paid" width="100%" /></p>

```mermaid
sequenceDiagram
    autonumber
    participant C as Customer
    participant A as ClientFlow (Next.js)
    participant S as Stripe
    participant D as Supabase Postgres
    C->>A: Open /invoice/<token> (no login)
    A->>D: Load invoice by token (service role, whitelisted fields)
    C->>A: Click "Pay"
    A->>D: Re-read amount + currency, check eligibility
    A->>S: Create Checkout Session (minor units from DB)
    A->>D: Insert payment (pending)
    S-->>C: Hosted checkout, test card
    S->>A: POST /api/stripe/webhook (signed raw body)
    A->>A: Verify signature (+ timestamp tolerance)
    A->>D: Claim event id (unique) – duplicates stop here
    A->>D: apply_successful_payment(): check amount/currency, payment=succeeded, invoice=paid
    A-->>C: Receipt email
    Note over A,D: The success redirect never marks anything paid
```

## 🖼 Screenshots

All screenshots are taken from the running app with the seeded demo account.

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/dashboard.png" alt="Dashboard with revenue chart and activity" /><br/><sub><b>Dashboard</b> – real statistics and 12-month revenue</sub></td>
    <td width="50%"><img src="docs/screenshots/invoice-form.png" alt="Invoice form with live totals" /><br/><sub><b>Invoice form</b> – live totals, re-verified on the server</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/invoices.png" alt="Invoice list with status filters" /><br/><sub><b>Invoices</b> – search, status/client/date filters, actions menu</sub></td>
    <td width="50%"><img src="docs/screenshots/invoice-detail.png" alt="Invoice detail with payment history" /><br/><sub><b>Invoice detail</b> – items, totals, payment history</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/public-invoice.png" alt="Public invoice page with Pay button" /><br/><sub><b>Public invoice</b> – what the customer sees, with <i>Pay</i></sub></td>
    <td width="50%"><img src="docs/screenshots/client-detail.png" alt="Client detail page" /><br/><sub><b>Client detail</b> – projects, invoices, payment history</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/projects.png" alt="Projects list" /><br/><sub><b>Projects</b> – statuses, budgets, filters</sub></td>
    <td width="50%"><img src="docs/screenshots/payments.png" alt="Payments list" /><br/><sub><b>Payments</b> – confirmed by Stripe webhooks</sub></td>
  </tr>
</table>

<p align="center">
  <img src="docs/screenshots/mobile-dashboard.png" alt="Mobile dashboard" width="260" />
  &nbsp;&nbsp;
  <img src="docs/screenshots/mobile-public-invoice.png" alt="Mobile public invoice" width="260" />
  <br/><sub>Fully responsive: mobile dashboard and public invoice</sub>
</p>

## 🧰 Tech stack

Next.js 16 (App Router, Server Components) · React 19 · TypeScript (strict) · Tailwind CSS 4 · shadcn/ui-style components on Radix · Lucide ·
React Hook Form + Zod 4 · Supabase (Postgres, Auth, Storage, RLS) · Stripe (Checkout + webhooks) · Resend · Recharts ·
`@react-pdf/renderer` · `decimal.js` · Vitest.

## 🏗 Architecture

```mermaid
flowchart LR
  subgraph Browser
    SC[Server Components<br/>reads] ~~~ CC[Client Components<br/>forms]
  end
  SC --> DB[server/db<br/>user-scoped queries]
  CC --> ACT[server/actions<br/>auth → Zod → service]
  ACT --> SVC[server/services<br/>invoice rules, status machine, email]
  DB --> PG[(Supabase Postgres<br/>RLS on every table)]
  SVC --> PG
  PUB[Public /invoice/token] --> ADM[service role<br/>one invoice, whitelisted DTO] --> PG
  STR[Stripe] -- signed webhook --> WH[/api/stripe/webhook/] --> PG
```

```
src/app          routes: (auth), (app) authenticated shell, invoice/[token] public portal, api/*
src/components   ui primitives, layout, shared widgets, feature components
src/lib          money, invoice calculation, status rules, Zod schemas, env, Supabase factories
src/server       actions, services, db queries, stripe, email, pdf
supabase         migrations + SQL security tests
tests            unit tests          scripts   seed + DB test runner
```

More detail in [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).

## 🗄 Database

```mermaid
erDiagram
  profiles ||--o{ clients : owns
  profiles ||--o{ projects : owns
  profiles ||--o{ invoices : owns
  profiles ||--o{ payments : owns
  clients ||--o{ projects : has
  clients ||--o{ invoices : billed
  projects ||--o{ invoices : "optional link"
  invoices ||--|{ invoice_items : contains
  invoices ||--o{ payments : "paid by"
  payment_events { text stripe_event_id UK }
```

| Migration | Contents |
| --- | --- |
| `0001_schema.sql` | Tables, constraints, indexes (incl. trigram search), `updated_at` triggers, signup trigger that creates the profile |
| `0002_functions.sql` | `guard_invoice_update` trigger, `save_invoice()`, `dashboard_stats()`, `apply_successful_payment()` |
| `0003_rls.sql` | RLS on every table + policies, explicit grants, privilege hardening |
| `0004_storage.sql` | Public-read `logos` bucket (2 MB, PNG/JPEG/WebP) with owner-only writes |

Highlights: `NUMERIC(12,2)` money, unique `(user_id, invoice_number)`, unique 64-hex `public_token` (two UUIDv4 from `pg_strong_random`),
`ON DELETE RESTRICT` toward clients, checks on dates/totals/statuses. Extra columns beyond the brief: `profiles.default_currency`, `invoice_prefix`,
`default_tax_rate`, `payment_instructions`, `next_invoice_number`, and `invoice_items.position`.

| Table | RLS policy |
| --- | --- |
| profiles | select/insert/update own row |
| clients | full CRUD on own rows |
| projects | own rows; referenced client must also belong to the user |
| invoices | own rows; client/project must belong to the user; **delete only drafts** |
| invoice_items | through the parent invoice; **writes only while it is a draft** |
| payments | **read own only**; users cannot insert/update/delete |
| payment_events | RLS on, no policies, privileges revoked – service role only |
| storage `logos` | public read; write/update/delete only under `<auth.uid()>/` |

## 🔒 Authentication and security

- **Supabase Auth** with cookie sessions via `@supabase/ssr`. `src/proxy.ts` (Next 16's replacement for middleware) refreshes sessions and redirects; every page and action also validates with `getUser()`.
- **RLS is the enforcement layer.** Authenticated reads/writes use the anon key + user JWT. Server code adds ownership checks for friendly errors, but a bug there cannot leak data.
- **"Paid" only from Stripe.** A database trigger rejects any end-user attempt to set `paid`. Only `apply_successful_payment()` (service role) can, after signature verification and an amount + currency match.
- **No trusted totals.** The Zod schema has no total fields; the server recomputes with `decimal.js`; the database cross-checks `subtotal = Σ items` and `total = subtotal − discount + tax`.
- **Public invoice** lookup by 64-hex token, drafts excluded, whitelisted DTO without internal ids, malformed tokens never reach the database.
- **Webhook**: raw-body signature verification with timestamp tolerance, unique event ledger, unique session ids, per-currency minor-unit conversion.
- **Uploads**: type allow-list, 2 MB limit, magic-byte check, bucket-level limits, owner-only paths. PDF logo fetching is limited to your Supabase Storage URL.
- Errors shown to users are generic; details are logged server-side. No secrets in the repo; `.env.example` contains placeholders only.

## 🚀 Setup

Requirements: Node 20.19+ (tested on 22), a Supabase project, a Stripe account in test mode, optionally a Resend account and the Stripe CLI.

<details open>
<summary><b>1 · Install</b></summary>

```bash
git clone <your-fork-url> clientflow && cd clientflow
npm install
cp .env.example .env.local        # Windows CMD: copy .env.example .env.local
```
</details>

<details open>
<summary><b>2 · Supabase</b></summary>

1. Create a project at [supabase.com](https://supabase.com).
2. **Run the migrations** in *SQL Editor*, in order: `supabase/migrations/0001` → `0004`.
   (Or with the CLI: `supabase link --project-ref <ref>` then `supabase db push`.)
3. Copy the **Project URL** (just `https://<ref>.supabase.co`, with no path), the `anon` key and the `service_role` key into `.env.local`.
   The service-role key is server-only – never prefix it with `NEXT_PUBLIC_`.
4. *Authentication → URL Configuration*: Site URL = your `NEXT_PUBLIC_APP_URL`; add `<APP_URL>/auth/callback` to Redirect URLs.
5. For quick local testing you can turn off *Confirm email* (*Authentication → Providers → Email*).
</details>

<details open>
<summary><b>3 · Stripe (test mode)</b></summary>

1. Enable **Test mode** and copy the secret key (`sk_test_…`) into `STRIPE_SECRET_KEY` (use the same account/sandbox for the CLI).
2. Forward webhooks locally with the [Stripe CLI](https://stripe.com/docs/stripe-cli):

   ```bash
   stripe login
   stripe listen --events checkout.session.completed,checkout.session.async_payment_succeeded,checkout.session.async_payment_failed,checkout.session.expired --forward-to localhost:3000/api/stripe/webhook
   ```

   Copy the printed `whsec_…` into `STRIPE_WEBHOOK_SECRET`, then restart `npm run dev`. **Keep this terminal open** while testing payments.
3. Pay with test card `4242 4242 4242 4242`, any future expiry, any CVC.
4. In production, add an endpoint `https://<your-domain>/api/stripe/webhook` with the same events and use its signing secret.
</details>

<details>
<summary><b>4 · Resend (optional)</b></summary>

Create an API key at [resend.com](https://resend.com) and set `RESEND_API_KEY` and `EMAIL_FROM`. With the shared `onboarding@resend.dev` sender, Resend only delivers to your own account email.
Without a key the app still works: emails are skipped and the UI says so ("Email not sent: …"). `EMAIL_DEV_MODE=log` prints emails to the console instead of sending.
</details>

<details open>
<summary><b>5 · Run and seed demo data</b></summary>

```bash
npm run dev            # http://localhost:3000
```

In a second terminal, create a demo account with realistic data (5 clients, 7 projects, 10 invoices in every status, payment history):

```bash
npx tsx scripts/seed-demo.ts --email demo@example.com --password "choose-a-password"
```

> `npm run seed -- --email …` also works in Git Bash/macOS/Linux, but Windows PowerShell 5.1 swallows the `--`, so the direct `npx tsx` form is the portable one.

The seed only touches the account you name, refuses to modify an account that already has data, and `--reset` works only on accounts the script itself created.
Demo payment ids (`cs_demo_*`) are fake and live only in your database. No demo password is committed – pick your own.
</details>

### Environment variables

| Variable | Required | Notes |
| --- | --- | --- |
| `NEXT_PUBLIC_APP_URL` | yes | Base URL for links, emails and Stripe redirects |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | yes | Public Supabase values |
| `SUPABASE_SERVICE_ROLE_KEY` | yes | **Server only.** Public invoices, checkout, webhook, seed |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` | for payments | Without them Pay / the webhook return a clear "not configured" error |
| `RESEND_API_KEY`, `EMAIL_FROM` | optional | Without them emails are skipped and reported |
| `EMAIL_DEV_MODE` | optional | `log` to print instead of sending |

## 🧪 Testing

```bash
npm run typecheck   # tsc --noEmit
npm run lint        # eslint
npm test            # 66 unit/integration tests (no credentials needed)
npm run test:db     # 62 SQL security checks on a scratch PostgreSQL (needs psql + a local server)
npm run build       # production build
```

**Unit tests** cover invoice calculation (tax, discount, rounding, decimal safety), minor-unit conversion (USD, JPY), the status machine (only the webhook can set `paid`),
validation and server-side recalculation against tampered totals, **webhook signature verification** (valid, missing, tampered, wrong secret, stale timestamp),
**duplicate webhook delivery**, amount/currency mismatch, retries after transient failures, expired sessions, **checkout eligibility** (draft, paid, cancelled, zero amount, already paid, reuse of an open session, Stripe failure),
**public invoice access** (malformed/unknown tokens, drafts, DTO without internal ids), PDF rendering and email escaping.

**Database tests** (`supabase/tests/rls.test.sql`) run on plain PostgreSQL with stand-ins for Supabase roles/auth: cross-user isolation on every table, forged ownership on insert,
users cannot set `paid`, locked fields after sending, `save_invoice` rules, `apply_successful_payment` (mismatch, idempotent replay, duplicate payment), ledger uniqueness, anonymous access denied, foreign-key restrictions.
See [`supabase/tests/README.md`](supabase/tests/README.md).

**Verified manually** against a real Supabase project and Stripe test mode: sign-in, seeded data, invoice creation, public link, Stripe Checkout payment, webhook → *Paid*, dashboard update.
**Not exercised:** Resend delivery and browser end-to-end automation.

<details>
<summary>Manual end-to-end checklist</summary>

1. Register → settings (company name, prefix) → add client → add project → create invoice with two items, tax and a discount.
2. Check the live total, save, open the detail page, **Download PDF**.
3. **Mark as sent** → copy the public link → open it in a private window.
4. Run `stripe listen`, click **Pay**, pay with `4242 4242 4242 4242`.
5. The public page flips to *Paid*, the invoice shows a succeeded payment, dashboard revenue increases and the CLI shows `200`. Resend the event from Stripe: no second payment appears.
</details>

## ☁️ Deployment

1. Push to GitHub and import the repo into [Vercel](https://vercel.com) (Next.js preset, `npm run build`).
2. Add the environment variables above; set `NEXT_PUBLIC_APP_URL` to your Vercel URL.
3. In Supabase, add the production URL to Auth *Site URL / Redirect URLs*.
4. In Stripe, add the production webhook endpoint (`/api/stripe/webhook`) and set its signing secret as `STRIPE_WEBHOOK_SECRET`.
5. `@react-pdf/renderer` is pure JavaScript (no headless browser) and listed in `serverExternalPackages`, so PDF routes run on Vercel's Node.js runtime.

A GitHub Actions workflow (`.github/workflows/ci.yml`) runs typecheck, lint, unit tests, DB tests and build on every push.

## ⚠️ Known limitations

- Dashboard totals use the account's default currency; invoices in other currencies are excluded and the UI says how many.
- A customer who pays twice (two separate sessions) is flagged in the server logs and stored as a second `succeeded` payment; the refund must be issued manually in Stripe. Reusing open Checkout Sessions makes this unlikely.
- Reminders are sent manually (button); there is no scheduler. Overdue status is derived at read time and needs no job.
- WebP logos work in the app but are not embedded in PDFs (react-pdf supports PNG/JPEG).
- No rate limiting on the public pages or the checkout endpoint beyond what the platform provides.
- No refunds, partial payments, recurring invoices or multi-user teams. English only.

## 📄 License

[MIT](LICENSE)
