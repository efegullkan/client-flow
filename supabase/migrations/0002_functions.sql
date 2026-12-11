-- ClientFlow – business functions and integrity triggers

-- ---------------------------------------------------------------------------
-- Guard: end users (JWT present) may never mark an invoice paid, and may not
-- change money fields / ownership once an invoice has left "draft".
-- Service-role / direct SQL calls have auth.uid() = null and are not restricted.
-- ---------------------------------------------------------------------------
create or replace function public.guard_invoice_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if auth.uid() is null then
    return new;
  end if;

  if new.user_id <> old.user_id or new.public_token <> old.public_token or new.invoice_number <> old.invoice_number then
    raise exception 'immutable_field' using errcode = 'P0001';
  end if;

  if new.status = 'paid' and old.status <> 'paid' then
    raise exception 'paid_requires_payment_confirmation' using errcode = 'P0001';
  end if;

  if old.status in ('paid', 'cancelled') then
    raise exception 'invoice_is_final' using errcode = 'P0001';
  end if;

  if old.status <> 'draft' and (
       new.client_id <> old.client_id
    or new.subtotal <> old.subtotal
    or new.tax_rate <> old.tax_rate
    or new.tax_amount <> old.tax_amount
    or new.discount_amount <> old.discount_amount
    or new.total <> old.total
    or new.currency <> old.currency
  ) then
    raise exception 'invoice_locked' using errcode = 'P0001';
  end if;

  if old.status <> 'draft' and new.status = 'draft' then
    raise exception 'invalid_status_transition' using errcode = 'P0001';
  end if;

  return new;
end;
$$;

create trigger invoices_guard before update on public.invoices
  for each row execute function public.guard_invoice_update();

-- ---------------------------------------------------------------------------
-- save_invoice: atomically create/update an invoice header + items.
-- SECURITY INVOKER => RLS applies. Totals are recomputed by the application
-- (src/lib/invoice-calc.ts) and re-verified here against the item rows.
-- ---------------------------------------------------------------------------
create or replace function public.save_invoice(p_invoice_id uuid, p_data jsonb, p_items jsonb)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_id uuid;
  v_prefix text;
  v_seq integer;
  v_number text;
  v_items_sum numeric(12,2);
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'invoice_requires_items' using errcode = 'P0001';
  end if;

  select coalesce(sum((i ->> 'total')::numeric), 0) into v_items_sum
  from jsonb_array_elements(p_items) i;
  if v_items_sum <> (p_data ->> 'subtotal')::numeric then
    raise exception 'subtotal_mismatch' using errcode = 'P0001';
  end if;

  if p_invoice_id is null then
    update public.profiles
       set next_invoice_number = next_invoice_number + 1
     where id = v_uid
    returning invoice_prefix, next_invoice_number - 1 into v_prefix, v_seq;
    if v_prefix is null then
      raise exception 'profile_missing' using errcode = 'P0001';
    end if;
    v_number := v_prefix || '-' || lpad(v_seq::text, 4, '0');

    insert into public.invoices (
      user_id, client_id, project_id, invoice_number, title, description, status,
      issue_date, due_date, subtotal, tax_rate, tax_amount, discount_amount, total, currency, notes
    ) values (
      v_uid,
      (p_data ->> 'client_id')::uuid,
      nullif(p_data ->> 'project_id', '')::uuid,
      v_number,
      p_data ->> 'title',
      nullif(p_data ->> 'description', ''),
      'draft',
      (p_data ->> 'issue_date')::date,
      (p_data ->> 'due_date')::date,
      (p_data ->> 'subtotal')::numeric,
      (p_data ->> 'tax_rate')::numeric,
      (p_data ->> 'tax_amount')::numeric,
      (p_data ->> 'discount_amount')::numeric,
      (p_data ->> 'total')::numeric,
      p_data ->> 'currency',
      nullif(p_data ->> 'notes', '')
    ) returning id into v_id;
  else
    update public.invoices set
      client_id = (p_data ->> 'client_id')::uuid,
      project_id = nullif(p_data ->> 'project_id', '')::uuid,
      title = p_data ->> 'title',
      description = nullif(p_data ->> 'description', ''),
      issue_date = (p_data ->> 'issue_date')::date,
      due_date = (p_data ->> 'due_date')::date,
      subtotal = (p_data ->> 'subtotal')::numeric,
      tax_rate = (p_data ->> 'tax_rate')::numeric,
      tax_amount = (p_data ->> 'tax_amount')::numeric,
      discount_amount = (p_data ->> 'discount_amount')::numeric,
      total = (p_data ->> 'total')::numeric,
      currency = p_data ->> 'currency',
      notes = nullif(p_data ->> 'notes', '')
    where id = p_invoice_id and user_id = v_uid and status = 'draft'
    returning id into v_id;
    if v_id is null then
      raise exception 'invoice_not_editable' using errcode = 'P0001';
    end if;
    delete from public.invoice_items where invoice_id = v_id;
  end if;

  insert into public.invoice_items (invoice_id, description, quantity, unit_price, total, position)
  select v_id, i ->> 'description', (i ->> 'quantity')::numeric, (i ->> 'unit_price')::numeric,
         (i ->> 'total')::numeric, (ord - 1)::integer
  from jsonb_array_elements(p_items) with ordinality as t(i, ord);

  return v_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- dashboard_stats: all dashboard numbers come from here (RLS applies).
-- Amounts are limited to p_currency; other_currency_invoices reports the rest.
-- ---------------------------------------------------------------------------
create or replace function public.dashboard_stats(p_currency text)
returns jsonb
language sql
stable
set search_path = ''
as $$
  with inv as (
    select status, due_date, total, currency from public.invoices
    where user_id = auth.uid()
  ),
  monthly as (
    select to_char(date_trunc('month', paid_at), 'YYYY-MM') as month, sum(amount) as revenue
    from public.payments
    where user_id = auth.uid() and status = 'succeeded' and currency = p_currency
      and paid_at >= date_trunc('month', now()) - interval '11 months'
    group by 1
  )
  select jsonb_build_object(
    'total_revenue', coalesce((select sum(amount) from public.payments
        where user_id = auth.uid() and status = 'succeeded' and currency = p_currency), 0),
    'paid_count', (select count(*) from inv where status = 'paid'),
    'pending_count', (select count(*) from inv where status = 'sent' and due_date >= current_date),
    'pending_amount', coalesce((select sum(total) from inv
        where status = 'sent' and due_date >= current_date and currency = p_currency), 0),
    'overdue_count', (select count(*) from inv where status in ('sent','overdue') and due_date < current_date),
    'overdue_amount', coalesce((select sum(total) from inv
        where status in ('sent','overdue') and due_date < current_date and currency = p_currency), 0),
    'client_count', (select count(*) from public.clients where user_id = auth.uid()),
    'active_projects', (select count(*) from public.projects
        where user_id = auth.uid() and status in ('planning','in_progress')),
    'other_currency_invoices', (select count(*) from inv where currency <> p_currency),
    'monthly', coalesce((select jsonb_agg(jsonb_build_object('month', month, 'revenue', revenue) order by month)
        from monthly), '[]'::jsonb)
  );
$$;

-- ---------------------------------------------------------------------------
-- apply_successful_payment: called ONLY by the Stripe webhook handler
-- (service role). Verifies amount/currency against the invoice, records the
-- payment and marks the invoice paid in a single transaction. Idempotent.
-- ---------------------------------------------------------------------------
create or replace function public.apply_successful_payment(
  p_session_id text,
  p_payment_intent text,
  p_invoice_id uuid,
  p_amount numeric,
  p_currency text,
  p_paid_at timestamptz
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_inv public.invoices%rowtype;
  v_pay public.payments%rowtype;
  v_outcome text;
begin
  select * into v_inv from public.invoices where id = p_invoice_id for update;
  if not found then
    raise exception 'invoice_not_found' using errcode = 'P0001';
  end if;
  if v_inv.total <> p_amount or upper(v_inv.currency) <> upper(p_currency) then
    raise exception 'amount_mismatch' using errcode = 'P0001';
  end if;

  select * into v_pay from public.payments where stripe_checkout_session_id = p_session_id for update;
  if found and v_pay.status = 'succeeded' then
    return jsonb_build_object('outcome', 'already_processed', 'user_id', v_inv.user_id);
  end if;

  if not found then
    insert into public.payments (user_id, invoice_id, stripe_checkout_session_id, stripe_payment_intent_id,
                                 amount, currency, status, paid_at)
    values (v_inv.user_id, v_inv.id, p_session_id, p_payment_intent, p_amount, v_inv.currency, 'succeeded', p_paid_at);
  else
    update public.payments
       set status = 'succeeded', stripe_payment_intent_id = coalesce(p_payment_intent, stripe_payment_intent_id),
           paid_at = p_paid_at
     where id = v_pay.id;
  end if;

  if v_inv.status in ('sent', 'overdue') then
    update public.invoices set status = 'paid' where id = v_inv.id;
    v_outcome := 'paid';
  elsif v_inv.status = 'paid' then
    v_outcome := 'duplicate_payment';       -- customer paid twice: needs a manual refund
  else
    v_outcome := 'payment_on_' || v_inv.status;
  end if;

  return jsonb_build_object('outcome', v_outcome, 'user_id', v_inv.user_id, 'invoice_id', v_inv.id);
end;
$$;

revoke all on function public.apply_successful_payment(text, text, uuid, numeric, text, timestamptz) from public, anon, authenticated;
grant execute on function public.apply_successful_payment(text, text, uuid, numeric, text, timestamptz) to service_role;
