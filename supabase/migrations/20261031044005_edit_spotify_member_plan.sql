create or replace function public.edit_spotify_member_plan(
  p_member_id uuid,
  p_subscription_id uuid,
  p_expected_current_service_account_id uuid,
  p_target_service_account_id uuid,
  p_login_email text,
  p_login_password text,
  p_email_password text,
  p_member_name text,
  p_profile_label text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  member_row record;
  updated_member_id uuid;
begin
  if not private.is_admin() then
    raise exception 'Admin required';
  end if;

  select m.current_subscription_id, m.service_account_id, m.status
  into member_row
  from public.spotify_member_accounts m
  where m.id = p_member_id
  for update;

  if not found or member_row.status <> 'assigned'
     or member_row.current_subscription_id is distinct from p_subscription_id then
    raise exception 'El miembro Spotify ya no está asignado a una venta activa';
  end if;
  if member_row.service_account_id is distinct from p_expected_current_service_account_id then
    raise exception 'El plan actual cambió; actualiza la página e inténtalo de nuevo';
  end if;
  if p_target_service_account_id is null then
    raise exception 'Selecciona un plan familiar destino';
  end if;

  updated_member_id := p_member_id;
  if p_target_service_account_id <> p_expected_current_service_account_id then
    updated_member_id := public.move_spotify_member(
      p_member_id,
      p_subscription_id,
      p_target_service_account_id,
      p_expected_current_service_account_id
    );
  end if;

  return public.update_spotify_member_credentials(
    updated_member_id,
    p_login_email,
    p_login_password,
    p_email_password,
    p_member_name,
    p_profile_label
  );
end;
$function$;

revoke all on function public.edit_spotify_member_plan(uuid, uuid, uuid, uuid, text, text, text, text, text)
from public, anon;
grant execute on function public.edit_spotify_member_plan(uuid, uuid, uuid, uuid, text, text, text, text, text)
to authenticated;
