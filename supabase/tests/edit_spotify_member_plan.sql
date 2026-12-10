-- Run in a disposable database: psql -v ON_ERROR_STOP=1 -f supabase/tests/edit_spotify_member_plan.sql
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated; end if;
end;
$$;

create schema private;
create function private.is_admin() returns boolean language sql stable as $$ select true $$;
create table public.spotify_member_accounts (
  id uuid primary key,
  current_subscription_id uuid not null,
  service_account_id uuid not null,
  status text not null
);
create table public.test_control (fail_credentials boolean not null);
insert into public.test_control values (false);
create table public.credential_calls (member_id uuid not null);
create table public.plan_move_calls (member_id uuid not null);

create function public.move_spotify_member(
  p_member_id uuid,
  p_subscription_id uuid,
  p_target_service_account_id uuid,
  p_expected_current_service_account_id uuid default null
)
returns uuid
language plpgsql
as $$
begin
  update public.spotify_member_accounts
  set service_account_id = p_target_service_account_id
  where id = p_member_id
    and current_subscription_id = p_subscription_id
    and service_account_id = p_expected_current_service_account_id
    and status = 'assigned';
  if not found then raise exception 'Stale assignment'; end if;
  insert into public.plan_move_calls values (p_member_id);
  return '10000000-0000-0000-0000-000000000002';
end;
$$;

create function public.update_spotify_member_credentials(
  p_member_id uuid,
  p_login_email text,
  p_login_password text default null,
  p_email_password text default null,
  p_member_name text default null,
  p_profile_label text default null
)
returns uuid
language plpgsql
as $$
begin
  if (select fail_credentials from public.test_control) then raise exception 'Injected credential failure'; end if;
  insert into public.credential_calls values (p_member_id);
  return p_member_id;
end;
$$;

\ir ../migrations/20261031034829_edit_spotify_member_plan.sql

insert into public.spotify_member_accounts (id, current_subscription_id, service_account_id, status)
values (
  '10000000-0000-0000-0000-000000000001',
  '20000000-0000-0000-0000-000000000001',
  '30000000-0000-0000-0000-000000000001',
  'assigned'
);

do $$
declare
  v_member_id uuid := '10000000-0000-0000-0000-000000000001';
  v_subscription_id uuid := '20000000-0000-0000-0000-000000000001';
  v_source_plan_id uuid := '30000000-0000-0000-0000-000000000001';
  v_target_plan_id uuid := '30000000-0000-0000-0000-000000000002';
begin
  perform public.edit_spotify_member_plan(
    v_member_id, v_subscription_id, v_source_plan_id, v_source_plan_id,
    'member@example.com', null, null, 'Member', 'Perfil'
  );
  if (select count(*) <> 1 from public.credential_calls where credential_calls.member_id = v_member_id) then
    raise exception 'Editing without changing plans must keep the current member';
  end if;
  if exists (select 1 from public.plan_move_calls) then
    raise exception 'Saving the current plan must not move the member';
  end if;
  delete from public.credential_calls;

  update public.test_control set fail_credentials = true;
  begin
    perform public.edit_spotify_member_plan(
      v_member_id, v_subscription_id, v_source_plan_id, v_target_plan_id,
      'fail@example.com', null, null, null, 'Miembro familiar'
    );
    raise exception 'Credential failure should abort the plan move';
  exception when others then
    if sqlerrm = 'Credential failure should abort the plan move' then raise; end if;
  end;

  if (select service_account_id <> v_source_plan_id from public.spotify_member_accounts where id = v_member_id) then
    raise exception 'Failed credential update left the member in the target plan';
  end if;
  if exists (select 1 from public.plan_move_calls)
     or exists (select 1 from public.credential_calls) then
    raise exception 'Failed edit left partial move or credential writes';
  end if;

  update public.test_control set fail_credentials = false;
  perform public.edit_spotify_member_plan(
    v_member_id, v_subscription_id, v_source_plan_id, v_target_plan_id,
    'member@example.com', null, null, 'Member', 'Perfil'
  );
  if (select service_account_id <> v_target_plan_id from public.spotify_member_accounts where id = v_member_id) then
    raise exception 'Successful edit did not keep the member in the target plan';
  end if;
  if not exists (
    select 1 from public.credential_calls
    where member_id = '10000000-0000-0000-0000-000000000002'
  ) then
    raise exception 'Credentials must be updated for the destination member returned by the move';
  end if;

  begin
    perform public.edit_spotify_member_plan(
      v_member_id, v_subscription_id, v_source_plan_id, v_source_plan_id,
      'member@example.com', null, null, 'Member', 'Perfil'
    );
    raise exception 'Stale expected plan should be rejected';
  exception when others then
    if sqlerrm = 'Stale expected plan should be rejected' then raise; end if;
  end;
  if (select service_account_id <> v_target_plan_id from public.spotify_member_accounts where id = v_member_id) then
    raise exception 'Stale edit changed the member plan';
  end if;

  if has_function_privilege('anon', 'public.edit_spotify_member_plan(uuid,uuid,uuid,uuid,text,text,text,text,text)', 'EXECUTE') then
    raise exception 'Anonymous role must not execute the edit RPC';
  end if;
  if not has_function_privilege('authenticated', 'public.edit_spotify_member_plan(uuid,uuid,uuid,uuid,text,text,text,text,text)', 'EXECUTE') then
    raise exception 'Authenticated role must execute the edit RPC';
  end if;
end;
$$;
