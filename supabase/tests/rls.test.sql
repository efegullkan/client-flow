-- ClientFlow – database security tests (RLS, guards, payment functions).
-- Run against a scratch database that has the migrations applied (see supabase/tests/README.md).
-- Every check raises an exception on failure; the script aborts on the first failure (ON_ERROR_STOP).
\set ON_ERROR_STOP on

begin;

create schema t;
grant usage on schema t to public;

create function t.login(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', uid::text, true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);
  execute 'set local role authenticated';
end $$;

create function t.anon() returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', '', true);
  perform set_config('request.jwt.claim.role', 'anon', true);
  execute 'set local role anon';
end $$;

create function t.admin() returns void language plpgsql as $$
begin
  execute 'reset role';
  perform set_config('request.jwt.claim.sub', '', true);
  perform set_config('request.jwt.claim.role', '', true);
end $$;

create function t.service() returns void language plpgsql as $$
begin
  execute 'reset role';
  perform set_config('request.jwt.claim.sub', '', true);
  perform set_config('request.jwt.claim.role', 'service_role', true);
  execute 'set local role service_role';
end $$;

create function t.check(ok boolean, msg text) returns void language plpgsql as $$
begin
  if not ok then raise exception 'FAILED: %', msg; end if;
  raise notice 'ok - %', msg;
end $$;

-- Runs a statement and requires it to fail with an error containing `expected`.
create function t.denied(stmt text, expected text, msg text) returns void language plpgsql as $$
declare m text;
begin
  begin
    execute stmt;
  exception when others then
    get stacked diagnostics m = message_text;
    if m ilike '%' || expected || '%' then
      raise notice 'ok - % (%)', msg, m;
      return;
    end if;
    raise exception 'FAILED: % — wrong error: %', msg, m;
  end;
  raise exception 'FAILED: % — statement succeeded but must be denied', msg;
end $$;

grant execute on all functions in schema t to public;

-- ---------------------------------------------------------------- fixtures
select t.admin();
insert into auth.users (id, email, raw_user_meta_data) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'a@example.com', '{"full_name":"Alice"}'),
  ('bbbbbbbb-0000-0000-0000-000000000002', 'b@example.com', '{"full_name":"Bob"}');

select t.check((select count(*) from public.profiles) = 2, 'signup trigger creates a profile per user');
select t.check((select full_name from public.profiles where email = 'a@example.com') = 'Alice', 'profile gets full_name from metadata');

insert into public.clients (id, user_id, name) values
  ('c1000000-0000-0000-0000-00000000000a', 'aaaaaaaa-0000-0000-0000-000000000001', 'Alice Client'),
  ('c2000000-0000-0000-0000-00000000000b', 'bbbbbbbb-0000-0000-0000-000000000002', 'Bob Client');
insert into public.projects (id, user_id, client_id, name) values
  ('d1000000-0000-0000-0000-00000000000a', 'aaaaaaaa-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-00000000000a', 'Alice Project'),
  ('d2000000-0000-0000-0000-00000000000b', 'bbbbbbbb-0000-0000-0000-000000000002', 'c2000000-0000-0000-0000-00000000000b', 'Bob Project');
insert into public.invoices (id, user_id, client_id, invoice_number, title, status, issue_date, due_date, subtotal, total) values
  ('e1000000-0000-0000-0000-00000000000a', 'aaaaaaaa-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-00000000000a', 'INV-9001', 'A sent', 'sent', current_date, current_date + 10, 100, 100),
  ('e1000000-0000-0000-0000-00000000000c', 'aaaaaaaa-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-00000000000a', 'INV-9002', 'A draft', 'draft', current_date, current_date + 10, 50, 50),
  ('e2000000-0000-0000-0000-00000000000b', 'bbbbbbbb-0000-0000-0000-000000000002', 'c2000000-0000-0000-0000-00000000000b', 'INV-9001', 'B sent', 'sent', current_date, current_date + 10, 200, 200);
insert into public.invoice_items (invoice_id, description, quantity, unit_price, total) values
  ('e1000000-0000-0000-0000-00000000000a', 'A item', 1, 100, 100),
  ('e1000000-0000-0000-0000-00000000000c', 'A draft item', 1, 50, 50),
  ('e2000000-0000-0000-0000-00000000000b', 'B item', 1, 200, 200);
insert into public.payments (user_id, invoice_id, stripe_checkout_session_id, amount, currency, status) values
  ('bbbbbbbb-0000-0000-0000-000000000002', 'e2000000-0000-0000-0000-00000000000b', 'cs_b_1', 200, 'USD', 'pending'),
  ('aaaaaaaa-0000-0000-0000-000000000001', 'e1000000-0000-0000-0000-00000000000a', 'cs_a_1', 100, 'USD', 'pending');
insert into public.payment_events (stripe_event_id, event_type) values ('evt_seed', 'x');

select t.check(length((select public_token from public.invoices limit 1)) = 64, 'public_token is 64 hex chars (244 random bits)');
select t.check((select count(distinct public_token) from public.invoices) = 3, 'public tokens are unique');

-- ---------------------------------------------------------------- isolation as Alice
select t.login('aaaaaaaa-0000-0000-0000-000000000001');
select t.check((select count(*) from public.clients) = 1, 'Alice sees only her own clients');
select t.check((select count(*) from public.invoices) = 2, 'Alice sees only her own invoices');
select t.check((select count(*) from public.invoice_items) = 2, 'Alice sees only items of her own invoices');
select t.check((select count(*) from public.projects) = 1, 'Alice sees only her own projects');
select t.check((select count(*) from public.profiles) = 1, 'Alice sees only her own profile');
select t.check((select count(*) from public.payments) = 1, 'Alice sees only her own payments');
select t.check((select count(*) from public.invoices where id = 'e2000000-0000-0000-0000-00000000000b') = 0, 'changing an id does not reveal Bob''s invoice');
select t.check((select count(*) from public.invoice_items where invoice_id = 'e2000000-0000-0000-0000-00000000000b') = 0, 'Bob''s items are invisible to Alice');

with u as (update public.clients set name = 'hacked' where id = 'c2000000-0000-0000-0000-00000000000b' returning 1)
select t.check((select count(*) from u) = 0, 'Alice cannot update Bob''s client');
with d as (delete from public.clients where id = 'c2000000-0000-0000-0000-00000000000b' returning 1)
select t.check((select count(*) from d) = 0, 'Alice cannot delete Bob''s client');
with u as (update public.profiles set full_name = 'hacked' where id = 'bbbbbbbb-0000-0000-0000-000000000002' returning 1)
select t.check((select count(*) from u) = 0, 'Alice cannot update Bob''s profile');

select t.denied($$insert into public.clients (user_id, name) values ('bbbbbbbb-0000-0000-0000-000000000002', 'x')$$, 'row-level security', 'Alice cannot create a client owned by Bob');
select t.denied($$insert into public.projects (user_id, client_id, name) values ('aaaaaaaa-0000-0000-0000-000000000001', 'c2000000-0000-0000-0000-00000000000b', 'x')$$, 'row-level security', 'Alice cannot attach a project to Bob''s client');
select t.denied($$insert into public.invoices (user_id, client_id, invoice_number, title, due_date) values ('aaaaaaaa-0000-0000-0000-000000000001', 'c2000000-0000-0000-0000-00000000000b', 'X-1', 'x', current_date)$$, 'row-level security', 'Alice cannot invoice Bob''s client');
select t.denied($$insert into public.invoices (user_id, client_id, project_id, invoice_number, title, due_date) values ('aaaaaaaa-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-00000000000a', 'd2000000-0000-0000-0000-00000000000b', 'X-2', 'x', current_date)$$, 'row-level security', 'Alice cannot link her invoice to Bob''s project');
select t.denied($$insert into public.invoice_items (invoice_id, description, quantity, unit_price, total) values ('e2000000-0000-0000-0000-00000000000b', 'x', 1, 1, 1)$$, 'row-level security', 'Alice cannot add items to Bob''s invoice');
select t.denied($$insert into public.invoice_items (invoice_id, description, quantity, unit_price, total) values ('e1000000-0000-0000-0000-00000000000a', 'x', 1, 1, 1)$$, 'row-level security', 'Alice cannot add items to her own SENT invoice');

-- ---------------------------------------------------------------- payment / status guards
select t.denied($$update public.invoices set status = 'paid' where id = 'e1000000-0000-0000-0000-00000000000a'$$, 'paid_requires_payment_confirmation', 'a user cannot mark an invoice paid');
select t.denied($$update public.invoices set status = 'paid' where id = 'e1000000-0000-0000-0000-00000000000c'$$, 'paid_requires_payment_confirmation', 'a user cannot mark a draft paid');
select t.denied($$update public.invoices set total = 1, subtotal = 1 where id = 'e1000000-0000-0000-0000-00000000000a'$$, 'invoice_locked', 'money fields are locked once sent');
select t.denied($$update public.invoices set invoice_number = 'HACK' where id = 'e1000000-0000-0000-0000-00000000000c'$$, 'immutable_field', 'invoice number is immutable');
select t.denied($$update public.invoices set status = 'draft' where id = 'e1000000-0000-0000-0000-00000000000a'$$, 'invalid_status_transition', 'a sent invoice cannot return to draft');
with d as (delete from public.invoices where id = 'e1000000-0000-0000-0000-00000000000a' returning 1)
select t.check((select count(*) from d) = 0, 'a sent invoice cannot be deleted');
with d as (delete from public.invoices where id = 'e1000000-0000-0000-0000-00000000000c' returning 1)
select t.check((select count(*) from d) = 1, 'a draft invoice can be deleted');
select t.denied($$insert into public.payments (user_id, invoice_id, amount, currency, status) values ('aaaaaaaa-0000-0000-0000-000000000001', 'e1000000-0000-0000-0000-00000000000a', 1, 'USD', 'succeeded')$$, 'permission denied', 'users cannot insert payments');
select t.denied($$update public.payments set status = 'succeeded' where stripe_checkout_session_id = 'cs_a_1'$$, 'permission denied', 'users cannot update payments');
select t.denied($$select * from public.payment_events$$, 'permission denied', 'users cannot read the webhook ledger');
select t.denied($$select public.apply_successful_payment('cs_a_1', 'pi_1', 'e1000000-0000-0000-0000-00000000000a', 100, 'USD', now())$$, 'permission denied', 'users cannot call apply_successful_payment');
select t.denied($$update public.profiles set invoice_prefix = 'bad prefix!' where id = 'aaaaaaaa-0000-0000-0000-000000000001'$$, 'check constraint', 'invalid invoice prefix is rejected');

-- ---------------------------------------------------------------- save_invoice
select t.check(
  (select public.save_invoice(null,
     '{"client_id":"c1000000-0000-0000-0000-00000000000a","project_id":"","title":"New","description":"","issue_date":"2030-01-01","due_date":"2030-01-15","subtotal":"30.00","tax_rate":"10.00","tax_amount":"3.00","discount_amount":"0.00","total":"33.00","currency":"USD","notes":""}'::jsonb,
     '[{"description":"a","quantity":"1.00","unit_price":"10.00","total":"10.00"},{"description":"b","quantity":"2.00","unit_price":"10.00","total":"20.00"}]'::jsonb)) is not null,
  'save_invoice creates an invoice with items');
select t.check((select invoice_number from public.invoices where title = 'New') = 'INV-0001', 'first invoice number is INV-0001');
select t.check((select count(*) from public.invoice_items i join public.invoices v on v.id = i.invoice_id where v.title = 'New') = 2, 'save_invoice stored both items');
select public.save_invoice(null,
     '{"client_id":"c1000000-0000-0000-0000-00000000000a","title":"Second","issue_date":"2030-01-01","due_date":"2030-01-15","subtotal":"10.00","tax_rate":"0.00","tax_amount":"0.00","discount_amount":"0.00","total":"10.00","currency":"USD"}'::jsonb,
     '[{"description":"a","quantity":"1.00","unit_price":"10.00","total":"10.00"}]'::jsonb);
select t.check((select invoice_number from public.invoices where title = 'Second') = 'INV-0002', 'invoice numbers increment per user');
select t.denied($$select public.save_invoice(null, '{"client_id":"c1000000-0000-0000-0000-00000000000a","title":"Bad","issue_date":"2030-01-01","due_date":"2030-01-15","subtotal":"999.00","tax_rate":"0","tax_amount":"0","discount_amount":"0","total":"999.00","currency":"USD"}'::jsonb, '[{"description":"a","quantity":"1","unit_price":"10","total":"10.00"}]'::jsonb)$$, 'subtotal_mismatch', 'save_invoice rejects totals that do not match the items');
select t.denied($$select public.save_invoice(null, '{"client_id":"c1000000-0000-0000-0000-00000000000a","title":"Bad","issue_date":"2030-01-01","due_date":"2030-01-15","subtotal":"0","tax_rate":"0","tax_amount":"0","discount_amount":"0","total":"0","currency":"USD"}'::jsonb, '[]'::jsonb)$$, 'invoice_requires_items', 'save_invoice requires at least one item');
select t.denied($$select public.save_invoice(null, '{"client_id":"c2000000-0000-0000-0000-00000000000b","title":"Steal","issue_date":"2030-01-01","due_date":"2030-01-15","subtotal":"10.00","tax_rate":"0","tax_amount":"0","discount_amount":"0","total":"10.00","currency":"USD"}'::jsonb, '[{"description":"a","quantity":"1","unit_price":"10","total":"10.00"}]'::jsonb)$$, 'row-level security', 'save_invoice cannot target another user''s client');
select t.denied($$select public.save_invoice('e1000000-0000-0000-0000-00000000000a', '{"client_id":"c1000000-0000-0000-0000-00000000000a","title":"Edit","issue_date":"2030-01-01","due_date":"2030-01-15","subtotal":"10.00","tax_rate":"0","tax_amount":"0","discount_amount":"0","total":"10.00","currency":"USD"}'::jsonb, '[{"description":"a","quantity":"1","unit_price":"10","total":"10.00"}]'::jsonb)$$, 'invoice_not_editable', 'a sent invoice cannot be edited through save_invoice');
select t.denied($$select public.save_invoice('e2000000-0000-0000-0000-00000000000b', '{"client_id":"c1000000-0000-0000-0000-00000000000a","title":"Edit","issue_date":"2030-01-01","due_date":"2030-01-15","subtotal":"10.00","tax_rate":"0","tax_amount":"0","discount_amount":"0","total":"10.00","currency":"USD"}'::jsonb, '[{"description":"a","quantity":"1","unit_price":"10","total":"10.00"}]'::jsonb)$$, 'invoice_not_editable', 'Bob''s invoice cannot be edited by Alice');

-- ---------------------------------------------------------------- dashboard stats (scoped)
select t.check((public.dashboard_stats('USD') ->> 'client_count')::int = 1, 'dashboard_stats counts only Alice''s clients');
select t.check((public.dashboard_stats('USD') ->> 'total_revenue')::numeric = 0, 'dashboard_stats revenue is 0 before any confirmed payment');

-- ---------------------------------------------------------------- Bob cannot see Alice, anon sees nothing
select t.login('bbbbbbbb-0000-0000-0000-000000000002');
select t.check((select count(*) from public.clients where name = 'Alice Client') = 0, 'Bob cannot see Alice''s clients');
select t.check((select count(*) from public.invoices) = 1, 'Bob sees exactly one invoice (his own)');
select t.anon();
select t.denied($$select * from public.invoices$$, 'permission denied', 'anon cannot read invoices');
select t.denied($$select * from public.clients$$, 'permission denied', 'anon cannot read clients');

-- ---------------------------------------------------------------- service role: webhook function
select t.service();
select t.denied($$select public.apply_successful_payment('cs_a_1', 'pi_1', 'e1000000-0000-0000-0000-00000000000a', 999, 'USD', now())$$, 'amount_mismatch', 'webhook rejects an amount that differs from the invoice');
select t.denied($$select public.apply_successful_payment('cs_a_1', 'pi_1', 'e1000000-0000-0000-0000-00000000000a', 100, 'EUR', now())$$, 'amount_mismatch', 'webhook rejects a currency that differs from the invoice');
select t.check((select status from public.invoices where id = 'e1000000-0000-0000-0000-00000000000a') = 'sent', 'invoice stays sent after rejected payments');
select t.check((public.apply_successful_payment('cs_a_1', 'pi_1', 'e1000000-0000-0000-0000-00000000000a', 100, 'USD', now()) ->> 'outcome') = 'paid', 'valid payment marks the invoice paid');
select t.check((select status from public.invoices where id = 'e1000000-0000-0000-0000-00000000000a') = 'paid', 'invoice status is paid');
select t.check((select status from public.payments where stripe_checkout_session_id = 'cs_a_1') = 'succeeded', 'payment row is succeeded');
select t.check((public.apply_successful_payment('cs_a_1', 'pi_1', 'e1000000-0000-0000-0000-00000000000a', 100, 'USD', now()) ->> 'outcome') = 'already_processed', 'replaying the same payment is a no-op');
select t.check((select count(*) from public.payments where invoice_id = 'e1000000-0000-0000-0000-00000000000a') = 1, 'no duplicate payment rows after replay');
select t.check((public.apply_successful_payment('cs_a_2', 'pi_2', 'e1000000-0000-0000-0000-00000000000a', 100, 'USD', now()) ->> 'outcome') = 'duplicate_payment', 'a second payment on a paid invoice is flagged, invoice stays paid');
select t.denied($$insert into public.payment_events (stripe_event_id, event_type) values ('evt_seed', 'x')$$, 'duplicate key', 'duplicate Stripe event ids are rejected by the ledger');

-- ---------------------------------------------------------------- final-state guards for users
select t.login('aaaaaaaa-0000-0000-0000-000000000001');
select t.denied($$update public.invoices set title = 'edit paid' where id = 'e1000000-0000-0000-0000-00000000000a'$$, 'invoice_is_final', 'a paid invoice can no longer be modified');
select t.check((public.dashboard_stats('USD') ->> 'total_revenue')::numeric = 200, 'dashboard revenue counts every confirmed payment (incl. the duplicate awaiting refund)');
select t.check((public.dashboard_stats('USD') ->> 'paid_count')::int = 1, 'dashboard paid count reflects the confirmed payment');

-- ---------------------------------------------------------------- referential safety
select t.admin();
select t.denied($$delete from public.clients where id = 'c1000000-0000-0000-0000-00000000000a'$$, 'violates foreign key', 'clients with invoices cannot be deleted');

select 'ALL DATABASE SECURITY TESTS PASSED' as result;
rollback;
