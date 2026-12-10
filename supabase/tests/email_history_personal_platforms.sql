-- Run with psql in a disposable database: psql -v ON_ERROR_STOP=1 -f supabase/tests/email_history_personal_platforms.sql
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated; end if;
end;
$$;

create schema auth;
create schema private;
create or replace function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid;
$$;
create table public.profiles (id uuid primary key, role text not null, status text not null);
create or replace function private.is_admin() returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin' and status = 'active');
$$;
create table public.email_addresses (id uuid primary key default gen_random_uuid(), email text not null);
grant usage on schema public, private to authenticated;
grant select on public.email_addresses to authenticated;

insert into public.profiles values
  ('00000000-0000-0000-0000-000000000001', 'admin', 'active'),
  ('00000000-0000-0000-0000-000000000002', 'customer', 'active');
insert into public.email_addresses (id, email) values
  ('10000000-0000-0000-0000-000000000001', 'first@example.com'),
  ('10000000-0000-0000-0000-000000000002', 'second@example.com');

\ir ../migrations/20261118234217_email_history_personal_platforms.sql

set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
select * from public.save_email_personal_platform('10000000-0000-0000-0000-000000000001', 'Supabase', 'Proyecto A', 'Clave A');
select * from public.save_email_personal_platform('10000000-0000-0000-0000-000000000002', 'supabase', 'Proyecto B', 'Clave B');
select * from public.save_email_personal_platform('10000000-0000-0000-0000-000000000001', 'SUPABASE', 'Proyecto A actualizado', 'Clave A actualizada');
reset role;

do $$
begin
  if (select count(*) from public.personal_platforms) <> 1 then raise exception 'Case-insensitive platform reuse failed'; end if;
  if (select count(*) from public.email_personal_platforms) <> 2 then raise exception 'Duplicate assignment was created'; end if;
  if (select notes from public.email_personal_platforms where email_address_id = '10000000-0000-0000-0000-000000000001') <> 'Proyecto A actualizado' then raise exception 'Assignment note was not updated'; end if;
  if (select notes from public.email_personal_platforms where email_address_id = '10000000-0000-0000-0000-000000000002') <> 'Proyecto B' then raise exception 'Notes are not independent'; end if;
  if (select platform_password from public.email_personal_platforms where email_address_id = '10000000-0000-0000-0000-000000000001') <> 'Clave A actualizada' then raise exception 'Personal platform password was not updated'; end if;
  if (select platform_password from public.email_personal_platforms where email_address_id = '10000000-0000-0000-0000-000000000002') <> 'Clave B' then raise exception 'Personal platform passwords are not independent'; end if;
end;
$$;

set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000002';
do $$
begin
  if (select count(*) from public.email_personal_platforms) <> 0 then raise exception 'Customer can read personal assignments'; end if;
  begin
    perform * from public.save_email_personal_platform('10000000-0000-0000-0000-000000000001', 'Denied', null, null);
    raise exception 'Customer could save a personal platform';
  exception when insufficient_privilege then null;
  end;
end;
$$;
reset role;

set role anon;
do $$
begin
  begin
    perform * from public.save_email_personal_platform('10000000-0000-0000-0000-000000000001', 'Denied', null, null);
    raise exception 'Anonymous session could save a personal platform';
  exception when insufficient_privilege then null;
  end;
end;
$$;
reset role;

delete from public.email_addresses where id = '10000000-0000-0000-0000-000000000001';
do $$
begin
  if (select count(*) from public.email_personal_platforms) <> 1 then raise exception 'Deleting an email did not remove only its assignments'; end if;
  if (select count(*) from public.personal_platforms) <> 1 then raise exception 'Deleting an email removed the reusable catalog entry'; end if;
end;
$$;
