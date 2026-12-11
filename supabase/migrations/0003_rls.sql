-- ClientFlow – Row Level Security
-- Every private table has RLS enabled. Users only ever see rows they own.

alter table public.profiles enable row level security;
alter table public.clients enable row level security;
alter table public.projects enable row level security;
alter table public.invoices enable row level security;
alter table public.invoice_items enable row level security;
alter table public.payments enable row level security;
alter table public.payment_events enable row level security;

-- profiles --------------------------------------------------------------
create policy profiles_select_own on public.profiles for select to authenticated
  using (id = (select auth.uid()));
create policy profiles_insert_own on public.profiles for insert to authenticated
  with check (id = (select auth.uid()));
create policy profiles_update_own on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- clients ---------------------------------------------------------------
create policy clients_select_own on public.clients for select to authenticated
  using (user_id = (select auth.uid()));
create policy clients_insert_own on public.clients for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy clients_update_own on public.clients for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy clients_delete_own on public.clients for delete to authenticated
  using (user_id = (select auth.uid()));

-- projects (client must belong to the same user) --------------------------
create policy projects_select_own on public.projects for select to authenticated
  using (user_id = (select auth.uid()));
create policy projects_insert_own on public.projects for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.clients c where c.id = client_id and c.user_id = (select auth.uid()))
  );
create policy projects_update_own on public.projects for update to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.clients c where c.id = client_id and c.user_id = (select auth.uid()))
  );
create policy projects_delete_own on public.projects for delete to authenticated
  using (user_id = (select auth.uid()));

-- invoices (client/project must belong to the same user; only drafts deletable)
create policy invoices_select_own on public.invoices for select to authenticated
  using (user_id = (select auth.uid()));
create policy invoices_insert_own on public.invoices for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.clients c where c.id = client_id and c.user_id = (select auth.uid()))
    and (project_id is null or exists (
      select 1 from public.projects p where p.id = project_id and p.user_id = (select auth.uid())))
  );
create policy invoices_update_own on public.invoices for update to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.clients c where c.id = client_id and c.user_id = (select auth.uid()))
    and (project_id is null or exists (
      select 1 from public.projects p where p.id = project_id and p.user_id = (select auth.uid())))
  );
create policy invoices_delete_own_draft on public.invoices for delete to authenticated
  using (user_id = (select auth.uid()) and status = 'draft');

-- invoice_items (through the parent invoice; writes only while draft) -----
create policy invoice_items_select_own on public.invoice_items for select to authenticated
  using (exists (select 1 from public.invoices i where i.id = invoice_id and i.user_id = (select auth.uid())));
create policy invoice_items_insert_own_draft on public.invoice_items for insert to authenticated
  with check (exists (select 1 from public.invoices i
    where i.id = invoice_id and i.user_id = (select auth.uid()) and i.status = 'draft'));
create policy invoice_items_update_own_draft on public.invoice_items for update to authenticated
  using (exists (select 1 from public.invoices i
    where i.id = invoice_id and i.user_id = (select auth.uid()) and i.status = 'draft'))
  with check (exists (select 1 from public.invoices i
    where i.id = invoice_id and i.user_id = (select auth.uid()) and i.status = 'draft'));
create policy invoice_items_delete_own_draft on public.invoice_items for delete to authenticated
  using (exists (select 1 from public.invoices i
    where i.id = invoice_id and i.user_id = (select auth.uid()) and i.status = 'draft'));

-- payments: read-only for owners. Inserts/updates happen via the service role.
create policy payments_select_own on public.payments for select to authenticated
  using (user_id = (select auth.uid()));

-- payment_events: RLS enabled with NO policies => invisible to anon/authenticated.
-- Only the service role (which bypasses RLS) can read/write the ledger.

-- Table privileges: defence in depth on top of RLS.
revoke all on public.payment_events from anon, authenticated;
revoke all on public.payments from anon;
revoke insert, update, delete on public.payments from authenticated;
revoke all on public.profiles, public.clients, public.projects, public.invoices, public.invoice_items from anon;

-- Explicit grants (RLS decides which rows; these decide which operations are possible at all).
-- Newer Supabase projects do not auto-grant new public tables to API roles, so state them here.
grant usage on schema public to anon, authenticated, service_role;
grant select, insert, update, delete on public.profiles, public.clients, public.projects,
  public.invoices, public.invoice_items to authenticated;
grant select on public.payments to authenticated;
grant all on all tables in schema public to service_role;

revoke execute on function public.save_invoice(uuid, jsonb, jsonb) from public, anon;
revoke execute on function public.dashboard_stats(text) from public, anon;
grant execute on function public.save_invoice(uuid, jsonb, jsonb) to authenticated, service_role;
grant execute on function public.dashboard_stats(text) to authenticated, service_role;
