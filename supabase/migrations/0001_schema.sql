-- ClientFlow – core schema
-- Money is always NUMERIC (never float). All primary keys are UUIDs.

create extension if not exists pgcrypto with schema extensions;
create extension if not exists pg_trgm with schema extensions;

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- profiles (1:1 with auth.users)
-- ---------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text,
  email text,
  company_name text,
  company_address text,
  company_logo text,
  phone text,
  default_currency text not null default 'USD'
    check (default_currency in ('USD','EUR','GBP','TRY','CAD','AUD','CHF','JPY')),
  invoice_prefix text not null default 'INV'
    check (invoice_prefix ~ '^[A-Za-z0-9-]{1,12}$'),
  default_tax_rate numeric(5,2) not null default 0
    check (default_tax_rate >= 0 and default_tax_rate <= 100),
  payment_instructions text,
  next_invoice_number integer not null default 1 check (next_invoice_number >= 1),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();

-- Create the profile row automatically after registration.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, email, full_name)
  values (new.id, new.email, nullif(new.raw_user_meta_data ->> 'full_name', ''))
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- clients
-- ---------------------------------------------------------------------------
create table public.clients (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 200),
  email text check (email is null or char_length(email) <= 320),
  company_name text,
  phone text,
  address text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index clients_user_created_idx on public.clients (user_id, created_at desc);
create index clients_name_trgm_idx on public.clients using gin (name extensions.gin_trgm_ops);
create trigger clients_updated_at before update on public.clients
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- projects
-- ---------------------------------------------------------------------------
create table public.projects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete restrict,
  name text not null check (char_length(name) between 1 and 200),
  description text,
  status text not null default 'planning'
    check (status in ('planning','in_progress','on_hold','completed','cancelled')),
  start_date date,
  due_date date,
  budget numeric(12,2) check (budget is null or budget >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (start_date is null or due_date is null or due_date >= start_date)
);
create index projects_user_created_idx on public.projects (user_id, created_at desc);
create index projects_client_idx on public.projects (client_id);
create index projects_user_status_idx on public.projects (user_id, status);
create index projects_name_trgm_idx on public.projects using gin (name extensions.gin_trgm_ops);
create trigger projects_updated_at before update on public.projects
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- invoices
-- ---------------------------------------------------------------------------
create table public.invoices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete restrict,
  project_id uuid references public.projects (id) on delete set null,
  invoice_number text not null,
  title text not null check (char_length(title) between 1 and 200),
  description text,
  status text not null default 'draft'
    check (status in ('draft','sent','paid','overdue','cancelled')),
  issue_date date not null default current_date,
  due_date date not null,
  subtotal numeric(12,2) not null default 0 check (subtotal >= 0),
  tax_rate numeric(5,2) not null default 0 check (tax_rate >= 0 and tax_rate <= 100),
  tax_amount numeric(12,2) not null default 0 check (tax_amount >= 0),
  discount_amount numeric(12,2) not null default 0 check (discount_amount >= 0),
  total numeric(12,2) not null default 0 check (total >= 0),
  currency text not null default 'USD'
    check (currency in ('USD','EUR','GBP','TRY','CAD','AUD','CHF','JPY')),
  -- 2 x UUIDv4 (pg_strong_random) => 244 random bits, URL safe.
  public_token text not null unique
    default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint invoices_number_unique unique (user_id, invoice_number),
  constraint invoices_dates_check check (due_date >= issue_date),
  constraint invoices_total_consistent check (total = subtotal - discount_amount + tax_amount),
  constraint invoices_discount_le_subtotal check (discount_amount <= subtotal)
);
create index invoices_user_created_idx on public.invoices (user_id, created_at desc);
create index invoices_user_status_idx on public.invoices (user_id, status);
create index invoices_user_due_idx on public.invoices (user_id, due_date);
create index invoices_client_idx on public.invoices (client_id);
create index invoices_project_idx on public.invoices (project_id);
create trigger invoices_updated_at before update on public.invoices
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- invoice_items
-- ---------------------------------------------------------------------------
create table public.invoice_items (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references public.invoices (id) on delete cascade,
  description text not null check (char_length(description) between 1 and 500),
  quantity numeric(12,2) not null check (quantity > 0),
  unit_price numeric(12,2) not null check (unit_price >= 0),
  total numeric(12,2) not null check (total >= 0),
  position integer not null default 0,
  created_at timestamptz not null default now()
);
create index invoice_items_invoice_idx on public.invoice_items (invoice_id, position);

-- ---------------------------------------------------------------------------
-- payments (written by the service role only; users may read their own)
-- ---------------------------------------------------------------------------
create table public.payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  invoice_id uuid not null references public.invoices (id) on delete restrict,
  stripe_checkout_session_id text unique,
  stripe_payment_intent_id text,
  amount numeric(12,2) not null check (amount >= 0),
  currency text not null,
  status text not null default 'pending'
    check (status in ('pending','succeeded','failed','expired','refunded')),
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index payments_intent_unique_idx on public.payments (stripe_payment_intent_id)
  where stripe_payment_intent_id is not null;
create index payments_user_created_idx on public.payments (user_id, created_at desc);
create index payments_invoice_idx on public.payments (invoice_id);
create index payments_user_status_idx on public.payments (user_id, status);
create trigger payments_updated_at before update on public.payments
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- payment_events (Stripe webhook idempotency ledger; service role only)
-- ---------------------------------------------------------------------------
create table public.payment_events (
  id uuid primary key default gen_random_uuid(),
  stripe_event_id text not null unique,
  event_type text not null,
  processed_at timestamptz,
  created_at timestamptz not null default now()
);
