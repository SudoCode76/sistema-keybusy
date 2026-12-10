-- Run with psql in a disposable database: psql -v ON_ERROR_STOP=1 -f supabase/tests/auto_renew_canceled_sale.sql
create extension if not exists pgcrypto;
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated; end if;
end;
$$;

create schema private;
create type public.account_status as enum ('active', 'inactive', 'dead', 'replaced');
create type public.subscription_status as enum ('active', 'pending_renewal', 'expired', 'canceled', 'inactive');
create type public.billing_status as enum ('pending', 'paid', 'canceled', 'waived');
create type public.currency_code as enum ('BOB', 'USDT');
create type public.payment_type as enum ('new', 'renewal', 'adjustment');
create function private.is_admin() returns boolean language sql stable as $$ select true $$;

create table public.services (id uuid primary key);
create table public.products (
  id uuid primary key, service_id uuid not null references public.services(id),
  slug text not null unique, purchase_mode text not null, status text not null default 'active',
  default_price_amount numeric(12, 2) not null default 0,
  default_price_currency public.currency_code not null default 'BOB'
);
create table public.customers (id uuid primary key);
create table public.service_accounts (
  id uuid primary key, service_id uuid not null references public.services(id),
  label text not null, login_email text, status public.account_status not null
);
create table public.subscriptions (
  id uuid primary key, customer_id uuid not null references public.customers(id),
  product_id uuid not null references public.products(id),
  service_account_id uuid references public.service_accounts(id),
  status public.subscription_status not null, starts_on date not null, ends_on date not null,
  duration_months integer not null, current_price_amount numeric(12, 2) not null,
  current_price_currency public.currency_code not null, current_exchange_rate numeric(12, 6),
  account_deactivated_on_cancel boolean not null default false, renewal_message_sent_at timestamptz
);
create table public.billing_cycles (
  id uuid primary key default gen_random_uuid(),
  subscription_id uuid not null references public.subscriptions(id),
  period_start date not null, period_end date not null, due_on date not null,
  status public.billing_status not null, expected_amount numeric(12, 2) not null,
  expected_currency public.currency_code not null, exchange_rate numeric(12, 6),
  expected_bob numeric(12, 2) not null, expected_usdt numeric(12, 2) not null
);
create table public.payments (
  id uuid primary key default gen_random_uuid(), customer_id uuid not null references public.customers(id),
  subscription_id uuid references public.subscriptions(id), billing_cycle_id uuid references public.billing_cycles(id),
  payment_type public.payment_type not null, amount numeric(12, 2) not null,
  currency public.currency_code not null, exchange_rate numeric(12, 6),
  amount_bob numeric(12, 2) not null, amount_usdt numeric(12, 2) not null
);
create table public.costs (id uuid primary key, subscription_id uuid not null references public.subscriptions(id), cost_type text not null);

insert into public.services values
  ('00000000-0000-0000-0000-000000000001'),
  ('00000000-0000-0000-0000-000000000002');
insert into public.products (id, service_id, slug, purchase_mode, default_price_amount) values
  ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000001', 'canva_profile', 'individual', 50),
  ('10000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000002', 'other_service', 'individual', 20);
insert into public.customers values
  ('20000000-0000-0000-0000-000000000001'),
  ('20000000-0000-0000-0000-000000000002'),
  ('20000000-0000-0000-0000-000000000003');
insert into public.service_accounts (id, service_id, label, login_email, status) values
  ('30000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000001', 'Canva A', 'client@example.com', 'inactive'),
  ('30000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000001', 'Canva B', 'other@example.com', 'inactive'),
  ('30000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000001', 'Canva C', 'ambiguous@example.com', 'inactive'),
  ('30000000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-000000000001', 'Canva D', 'used@example.com', 'inactive'),
  ('30000000-0000-0000-0000-000000000005', '00000000-0000-0000-0000-000000000001', 'Canva E', 'duplicate@example.com', 'inactive'),
  ('30000000-0000-0000-0000-000000000006', '00000000-0000-0000-0000-000000000001', 'Canva F', 'rollback@example.com', 'inactive');
insert into public.subscriptions (
  id, customer_id, product_id, service_account_id, status, starts_on, ends_on,
  duration_months, current_price_amount, current_price_currency, account_deactivated_on_cancel
) values
  ('40000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001', 'canceled', '2026-01-01', '2026-02-01', 1, 40, 'BOB', true),
  ('40000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000002', 'canceled', '2026-01-01', '2026-02-01', 1, 40, 'BOB', false),
  ('40000000-0000-0000-0000-000000000003', '20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000003', 'canceled', '2026-01-01', '2026-02-01', 1, 40, 'BOB', true),
  ('40000000-0000-0000-0000-000000000004', '20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000003', 'canceled', '2026-01-01', '2026-02-01', 1, 40, 'BOB', true),
  ('40000000-0000-0000-0000-000000000005', '20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000004', 'canceled', '2026-01-01', '2026-02-01', 1, 40, 'BOB', true),
  ('40000000-0000-0000-0000-000000000007', '20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000002', '30000000-0000-0000-0000-000000000004', 'active', '2026-01-01', '2027-01-01', 1, 20, 'BOB', false),
  ('40000000-0000-0000-0000-000000000008', '20000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000005', 'canceled', '2026-01-01', '2026-02-01', 1, 40, 'BOB', true),
  ('40000000-0000-0000-0000-000000000009', '20000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000001', null, 'active', '2026-01-01', '2027-01-01', 1, 50, 'BOB', false),
  ('40000000-0000-0000-0000-000000000010', '20000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000006', 'canceled', '2026-01-01', '2026-02-01', 1, 40, 'BOB', true);
insert into public.billing_cycles (
  subscription_id, period_start, period_end, due_on, status,
  expected_amount, expected_currency, expected_bob, expected_usdt
) values (
  '40000000-0000-0000-0000-000000000001', '2026-01-01', '2026-02-01', '2026-01-01',
  'canceled', 40, 'BOB', 40, 0
);
insert into public.costs values (
  '50000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000001', 'purchase'
);

\ir ../migrations/20261026050123_auto_renew_canceled_sale.sql

create function public.fail_test_payment_insert() returns trigger
language plpgsql as $$
begin
  if new.customer_id = '20000000-0000-0000-0000-000000000003' then
    raise exception 'Injected payment failure';
  end if;
  return new;
end;
$$;
create trigger fail_test_payment_insert before insert on public.payments
for each row execute function public.fail_test_payment_insert();

do $$
declare
  renewed_id uuid;
  previous_cycles integer;
  previous_payments integer;
begin
  begin
    perform public.renew_canceled_sale('20000000-0000-0000-0000-000000000002', 'canva_profile', 'client@example.com', '2026-10-26', 1, 50, 'BOB', 10);
    raise exception 'Different customer should not match';
  exception when others then
    if sqlerrm = 'Different customer should not match' then raise; end if;
  end;

  select public.renew_canceled_sale(
    '20000000-0000-0000-0000-000000000001', 'canva_profile', ' Client@Example.com ',
    '2026-10-26', 2, 80, 'BOB', 10
  ) into renewed_id;
  if renewed_id <> '40000000-0000-0000-0000-000000000001' then raise exception 'Renewal used a different subscription'; end if;
  if (select count(*) <> 9 from public.subscriptions) then raise exception 'Renewal created another subscription'; end if;
  if (select status <> 'active' or account_deactivated_on_cancel or starts_on <> '2026-10-26'
      or ends_on <> '2026-12-26' or duration_months <> 2 or current_price_amount <> 80
      from public.subscriptions where id = renewed_id) then raise exception 'Subscription fields were not updated'; end if;
  if (select status <> 'active' from public.service_accounts where id = '30000000-0000-0000-0000-000000000001') then raise exception 'Account was not reactivated'; end if;
  if (select count(*) <> 2 from public.billing_cycles where subscription_id = renewed_id)
     or (select count(*) <> 1 from public.billing_cycles where subscription_id = renewed_id and status = 'paid') then raise exception 'Old cycle was lost or new paid cycle missing'; end if;
  if (select count(*) <> 1 from public.payments where subscription_id = renewed_id and payment_type = 'renewal') then raise exception 'Renewal payment count is wrong'; end if;
  if (select expected_bob <> 80 or expected_usdt <> 8 from public.billing_cycles where subscription_id = renewed_id and status = 'paid') then raise exception 'New cycle totals are wrong'; end if;
  if (select count(*) <> 1 from public.costs where subscription_id = renewed_id) then raise exception 'Purchase cost changed'; end if;

  select count(*) into previous_cycles from public.billing_cycles;
  select count(*) into previous_payments from public.payments;
  begin
    perform public.renew_canceled_sale('20000000-0000-0000-0000-000000000001', 'canva_profile', 'client@example.com', '2026-10-26', 1, 50, 'BOB', 10);
    raise exception 'Repeated renewal should fail';
  exception when others then
    if sqlerrm = 'Repeated renewal should fail' then raise; end if;
  end;
  if (select count(*) <> previous_cycles from public.billing_cycles)
     or (select count(*) <> previous_payments from public.payments) then raise exception 'Repeated renewal left writes'; end if;

  begin
    perform public.renew_canceled_sale('20000000-0000-0000-0000-000000000001', 'canva_profile', 'other@example.com', '2026-10-26', 1, 50, 'BOB', 10);
    raise exception 'Cancellation flag is required';
  exception when others then
    if sqlerrm = 'Cancellation flag is required' then raise; end if;
  end;
  begin
    perform public.renew_canceled_sale('20000000-0000-0000-0000-000000000001', 'canva_profile', 'ambiguous@example.com', '2026-10-26', 1, 50, 'BOB', 10);
    raise exception 'Ambiguous matches should not renew';
  exception when others then
    if sqlerrm = 'Ambiguous matches should not renew' then raise; end if;
  end;
  begin
    perform public.renew_canceled_sale('20000000-0000-0000-0000-000000000001', 'canva_profile', 'used@example.com', '2026-10-26', 1, 50, 'BOB', 10);
    raise exception 'Account with another active sale should not renew';
  exception when others then
    if sqlerrm = 'Account with another active sale should not renew' then raise; end if;
  end;
  begin
    perform public.renew_canceled_sale('20000000-0000-0000-0000-000000000002', 'canva_profile', 'duplicate@example.com', '2026-10-26', 1, 50, 'BOB', 10);
    raise exception 'Customer with another active service sale should not renew';
  exception when others then
    if sqlerrm = 'Customer with another active service sale should not renew' then raise; end if;
  end;
  begin
    perform public.renew_canceled_sale('20000000-0000-0000-0000-000000000003', 'canva_profile', 'rollback@example.com', '2026-10-26', 1, 50, 'BOB', 10);
    raise exception 'Injected payment failure should abort renewal';
  exception when others then
    if sqlerrm = 'Injected payment failure should abort renewal' then raise; end if;
  end;

  if (select count(*) <> previous_cycles from public.billing_cycles)
     or (select count(*) <> previous_payments from public.payments) then raise exception 'Rejected renewal left writes'; end if;
  if (select count(*) <> 6 from public.subscriptions where status = 'canceled') then raise exception 'A rejected sale was reactivated'; end if;
  if (select status <> 'inactive' from public.service_accounts where id = '30000000-0000-0000-0000-000000000006') then raise exception 'Failed renewal partially reactivated its account'; end if;
end;
$$;

