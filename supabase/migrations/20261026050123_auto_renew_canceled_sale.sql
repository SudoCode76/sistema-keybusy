create or replace function public.renew_canceled_sale(
  p_customer_id uuid,
  p_product_slug text,
  p_email text,
  p_starts_on date,
  p_duration_months integer,
  p_price_amount numeric default null,
  p_price_currency public.currency_code default null,
  p_exchange_rate numeric default null
)
returns uuid
language plpgsql
security definer
set search_path = public, private
as $$
declare
  v_candidate record;
  v_candidate_count integer := 0;
  v_subscription_id uuid;
  v_account_id uuid;
  v_product_id uuid;
  v_service_id uuid;
  v_default_price_amount numeric(12, 2);
  v_default_price_currency public.currency_code;
  v_price_amount numeric(12, 2);
  v_price_currency public.currency_code;
  v_amount_bob numeric(12, 2);
  v_amount_usdt numeric(12, 2);
  v_cycle_id uuid;
  v_email text := lower(btrim(p_email));
begin
  if not private.is_admin() then
    raise exception 'Admin required';
  end if;

  if p_customer_id is null or nullif(v_email, '') is null then
    raise exception 'No se pudo identificar el cliente y correo para recuperar la venta';
  end if;
  if p_starts_on is null or p_duration_months is null or p_duration_months < 1 then
    raise exception 'El inicio y la duración de la renovación no son válidos';
  end if;
  if p_price_amount < 0 or (p_exchange_rate is not null and p_exchange_rate <= 0) then
    raise exception 'El precio o tipo de cambio no son válidos';
  end if;

  select p.id, p.service_id, p.default_price_amount, p.default_price_currency
  into v_product_id, v_service_id, v_default_price_amount, v_default_price_currency
  from public.products p
  where p.slug = p_product_slug
    and p.status = 'active'
    and p.purchase_mode = 'individual';

  if not found then
    raise exception 'El producto no permite recuperar esta cuenta';
  end if;

  v_price_amount := coalesce(p_price_amount, v_default_price_amount, 0);
  v_price_currency := coalesce(p_price_currency, v_default_price_currency, 'BOB');

  for v_candidate in
    select s.id, s.service_account_id
    from public.subscriptions s
    join public.products p on p.id = s.product_id
    join public.service_accounts a on a.id = s.service_account_id
    where s.customer_id = p_customer_id
      and p.id = v_product_id
      and s.status = 'canceled'
      and s.account_deactivated_on_cancel
      and a.status = 'inactive'
      and lower(btrim(a.login_email)) = v_email
    order by s.id
    for update of s, a
  loop
    v_candidate_count := v_candidate_count + 1;
    v_subscription_id := v_candidate.id;
    v_account_id := v_candidate.service_account_id;
  end loop;

  if v_candidate_count > 1 then
    raise exception 'Hay más de una venta cancelada que coincide con el cliente, producto y correo; no se puede recuperar automáticamente';
  end if;
  if v_candidate_count = 0 then
    raise exception 'No existe una venta cancelada recuperable que coincida con este cliente, producto y correo';
  end if;

  if exists (
    select 1 from public.subscriptions other_sale
    where other_sale.service_account_id = v_account_id
      and other_sale.id <> v_subscription_id
      and other_sale.status in ('active', 'pending_renewal')
  ) then
    raise exception 'La cuenta ya está vinculada a otra venta activa';
  end if;
  if exists (
    select 1
    from public.subscriptions other_sale
    join public.products other_product on other_product.id = other_sale.product_id
    where other_sale.customer_id = p_customer_id
      and other_sale.id <> v_subscription_id
      and other_product.service_id = v_service_id
      and other_sale.status in ('active', 'pending_renewal')
  ) then
    raise exception 'El cliente ya tiene otra venta activa para este servicio';
  end if;

  if v_price_amount < 0 then
    raise exception 'El precio no puede ser negativo';
  end if;

  if v_price_currency = 'BOB' then
    v_amount_bob := v_price_amount;
    v_amount_usdt := case when p_exchange_rate > 0 then v_price_amount / p_exchange_rate else 0 end;
  else
    v_amount_usdt := v_price_amount;
    v_amount_bob := case when p_exchange_rate > 0 then v_price_amount * p_exchange_rate else 0 end;
  end if;

  update public.subscriptions
  set status = 'active',
      account_deactivated_on_cancel = false,
      starts_on = p_starts_on,
      ends_on = p_starts_on + (p_duration_months * interval '1 month'),
      duration_months = p_duration_months,
      current_price_amount = v_price_amount,
      current_price_currency = v_price_currency,
      current_exchange_rate = p_exchange_rate,
      renewal_message_sent_at = null
  where id = v_subscription_id;

  update public.service_accounts
  set status = 'active'
  where id = v_account_id and status = 'inactive';
  if not found then
    raise exception 'La cuenta dejó de estar inactiva y no se pudo recuperar';
  end if;

  insert into public.billing_cycles (
    subscription_id, period_start, period_end, due_on, status,
    expected_amount, expected_currency, exchange_rate, expected_bob, expected_usdt
  ) values (
    v_subscription_id,
    p_starts_on,
    p_starts_on + (p_duration_months * interval '1 month'),
    p_starts_on,
    'paid',
    v_price_amount,
    v_price_currency,
    p_exchange_rate,
    v_amount_bob,
    v_amount_usdt
  ) returning id into v_cycle_id;

  insert into public.payments (
    customer_id, subscription_id, billing_cycle_id, payment_type,
    amount, currency, exchange_rate, amount_bob, amount_usdt
  ) values (
    p_customer_id, v_subscription_id, v_cycle_id, 'renewal',
    v_price_amount, v_price_currency, p_exchange_rate, v_amount_bob, v_amount_usdt
  );

  return v_subscription_id;
end;
$$;

revoke all on function public.renew_canceled_sale(
  uuid, text, text, date, integer, numeric, public.currency_code, numeric
) from public, anon;
grant execute on function public.renew_canceled_sale(
  uuid, text, text, date, integer, numeric, public.currency_code, numeric
) to authenticated;
