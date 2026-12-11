# ClientFlow – Architecture

## Layers

```
Browser ── Server Components (reads) ──► src/server/db/*        user-scoped Supabase client (RLS enforced)
        └─ Client Components (forms) ─► src/server/actions/*   "use server": auth → Zod validate → service
                                           └► src/server/services/*  business rules (invoice calc, status, email)
Public customer ─► /invoice/[token] ──► src/server/services/public-invoice.ts   service role, one invoice, whitelisted DTO
                └► POST /api/public/invoice/[token]/checkout ─► src/server/stripe/checkout.ts
Stripe ─► POST /api/stripe/webhook ─► signature check ─► idempotency ledger ─► SQL apply_successful_payment()
```

Folder map

| Path | Responsibility |
| --- | --- |
| `src/app` | Routes. `(auth)` public auth pages, `(app)` authenticated shell, `invoice/[token]` public portal, `api/*` route handlers |
| `src/components` | `ui` (shadcn-style primitives), `layout`, `shared` (filter bar, pagination, status badges), feature folders |
| `src/lib` | Pure code shared by client and server: money, invoice calculation, status machine, Zod schemas, env, Supabase factories |
| `src/server` | Server-only: actions, services, DB queries, Stripe, email, PDF |
| `supabase/migrations` | Schema, functions/triggers, RLS, storage |
| `supabase/tests` | SQL security tests + stubs for running on plain PostgreSQL |
| `tests` | Vitest unit tests |
| `scripts` | Seed script and DB test runner |

## Key decisions

1. **RLS is the enforcement layer.** All authenticated reads/writes use the anon key + the user's JWT. Server code
   also checks ownership, but a bug there cannot leak data because the database refuses.
2. **Service role in three places only**: public invoice lookup, Stripe webhook/checkout, seed script. Each is
   `server-only` and returns whitelisted data.
3. **Money**: `NUMERIC(12,2)` in Postgres, `decimal.js` in TypeScript, strings across the wire, integer minor units
   only at the Stripe boundary. One calculation function (`src/lib/invoice-calc.ts`) is used by the form preview and
   the server. The server never reads totals from the browser; the database re-checks `subtotal = sum(items)` and
   `total = subtotal − discount + tax`.
4. **"Paid" can only come from a verified webhook.** A DB trigger rejects any end-user update that sets `paid`;
   `apply_successful_payment()` is executable by `service_role` only, validates amount + currency against the invoice
   and updates payment + invoice in one transaction.
5. **Idempotency**: `payment_events.stripe_event_id` is unique (insert-first claim), `payments.stripe_checkout_session_id`
   is unique, and `apply_successful_payment` is a no-op when the session already succeeded.
6. **Overdue is derived**, not stored: `sent` + `due_date < today`. The UI, filters and dashboard use the same rule, so
   there is no cron job to run or drift.
7. **Atomic invoice writes**: `save_invoice()` (SECURITY INVOKER) writes header + items in one transaction and allocates
   the invoice number from a per-user counter.

## Payment sequence

1. Customer opens `/invoice/<token>` → server loads the invoice with the service role by token.
2. **Pay** → `POST /api/public/invoice/<token>/checkout` → eligibility checks → Checkout Session created with the
   amount from the DB → `payments` row `pending`.
3. Customer pays on Stripe → redirected to `/invoice/<token>?checkout=success` (display only; page polls).
4. Stripe → `POST /api/stripe/webhook` → raw body + signature verified → event claimed → payment recorded, invoice `paid`
   → receipt email.
