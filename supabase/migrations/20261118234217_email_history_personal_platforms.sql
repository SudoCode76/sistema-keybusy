create table public.personal_platforms (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  name_normalized text generated always as (lower(btrim(name))) stored,
  created_at timestamptz not null default now(),
  constraint personal_platforms_name_length check (char_length(btrim(name)) between 1 and 80)
);

create unique index personal_platforms_name_normalized_unique
  on public.personal_platforms (name_normalized);

create table public.email_personal_platforms (
  email_address_id uuid not null references public.email_addresses(id) on delete cascade,
  personal_platform_id uuid not null references public.personal_platforms(id) on delete cascade,
  platform_password text,
  notes text,
  created_at timestamptz not null default now(),
  constraint email_personal_platforms_password_length check (platform_password is null or char_length(platform_password) <= 1000),
  constraint email_personal_platforms_notes_length check (notes is null or char_length(notes) <= 1000),
  primary key (email_address_id, personal_platform_id)
);

create index email_personal_platforms_personal_platform_id_idx
  on public.email_personal_platforms (personal_platform_id);

create or replace function public.save_email_personal_platform(
  p_email_address_id uuid,
  p_name text,
  p_notes text,
  p_password text
)
returns table (id uuid, name text, notes text, password text)
language plpgsql
security invoker
set search_path = ''
as $$
declare
  platform_id uuid;
begin
  if nullif(btrim(p_name), '') is null then
    raise exception 'El nombre de la plataforma es obligatorio';
  end if;
  if char_length(btrim(p_name)) > 80 then
    raise exception 'El nombre de la plataforma no puede superar los 80 caracteres';
  end if;
  if p_notes is not null and char_length(p_notes) > 1000 then
    raise exception 'La nota no puede superar los 1000 caracteres';
  end if;
  if p_password is not null and char_length(p_password) > 1000 then
    raise exception 'La contraseña no puede superar los 1000 caracteres';
  end if;

  insert into public.personal_platforms (name)
  values (btrim(p_name))
  on conflict (name_normalized) do update set name = public.personal_platforms.name
  returning public.personal_platforms.id into platform_id;

  insert into public.email_personal_platforms as assignment (
    email_address_id,
    personal_platform_id,
    notes,
    platform_password
  )
  values (p_email_address_id, platform_id, nullif(btrim(p_notes), ''), nullif(p_password, ''))
  on conflict (email_address_id, personal_platform_id)
  do update set notes = excluded.notes, platform_password = excluded.platform_password;

  return query
    select platform.id, platform.name, assignment.notes, assignment.platform_password
    from public.email_personal_platforms assignment
    join public.personal_platforms platform on platform.id = assignment.personal_platform_id
    where assignment.email_address_id = p_email_address_id
      and platform.id = platform_id;
end;
$$;

alter table public.personal_platforms enable row level security;
alter table public.email_personal_platforms enable row level security;

create policy "personal_platforms_admin_all"
  on public.personal_platforms for all
  using (private.is_admin())
  with check (private.is_admin());

create policy "email_personal_platforms_admin_all"
  on public.email_personal_platforms for all
  using (private.is_admin())
  with check (private.is_admin());

revoke all on public.personal_platforms, public.email_personal_platforms from public, anon;
grant select, insert, update on public.personal_platforms to authenticated;
grant select, insert, update, delete on public.email_personal_platforms to authenticated;
revoke all on function public.save_email_personal_platform(uuid, text, text, text) from public, anon;
grant execute on function public.save_email_personal_platform(uuid, text, text, text) to authenticated;
