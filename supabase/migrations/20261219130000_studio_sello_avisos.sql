-- D082: el calendario del sello vive en danzinrecords@gmail.com. Cada miembro pone su correo de Google
-- en «Yo» y el calendario se le comparte solo. En cada lanzamiento se elige a quién le salta (todo el
-- colectivo, secciones o personas) y qué recordatorios llegan (semana antes, día antes, mismo día,
-- fechas de tareas). No se borra ningún dato.

alter table public.studio_releases
  add column if not exists audience text not null default 'todos' check (audience in ('todos', 'areas', 'personas')),
  add column if not exists audience_areas text[] not null default '{}' check (cardinality(audience_areas) <= 20),
  add column if not exists audience_members uuid[] not null default '{}' check (cardinality(audience_members) <= 60),
  add column if not exists reminders text[] not null default '{semana,dia,mismo}'
    check (reminders <@ array['semana', 'dia', 'mismo', 'tareas']::text[]);
grant insert (audience, audience_areas, audience_members, reminders) on public.studio_releases to authenticated;
grant update (audience, audience_areas, audience_members, reminders) on public.studio_releases to authenticated;

create or replace function public.studio_releases_touch() returns trigger
language plpgsql set search_path = public as $$
begin
  if row(new.title, new.artist, new.kind, new.catalog_no, new.stage, new.release_date, new.owner_id, new.checklist, new.links, new.notes,
         new.audience, new.audience_areas, new.audience_members, new.reminders)
     is distinct from row(old.title, old.artist, old.kind, old.catalog_no, old.stage, old.release_date, old.owner_id, old.checklist, old.links, old.notes,
         old.audience, old.audience_areas, old.audience_members, old.reminders)
     and new.updated_at is not distinct from old.updated_at then
    new.updated_at := now();
  end if;
  if new.release_date is distinct from old.release_date and new.gcal_off and new.gcal_synced_at is not distinct from old.gcal_synced_at then
    new.gcal_off := false;
  end if;
  return new;
end $$;

-- Correo de Google de cada miembro: lo ve él y los administradores; lo usa la sincronización.
create table if not exists public.studio_google_accounts (
  member_id uuid primary key references public.studio_members(id) on delete cascade,
  email text not null check (char_length(email) <= 120 and email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  updated_at timestamptz not null default now()
);
alter table public.studio_google_accounts enable row level security;
revoke all on public.studio_google_accounts from anon, authenticated;
grant select on public.studio_google_accounts to authenticated;
drop policy if exists studio_google_accounts_read on public.studio_google_accounts;
create policy studio_google_accounts_read on public.studio_google_accounts for select to authenticated
  using (member_id = public.studio_current_member() or public.studio_current_role() = 'admin');

create or replace function public.studio_set_google_email(p_email text) returns void
language plpgsql security definer set search_path = public as $$
declare v_me uuid := public.studio_current_member(); v_email text := lower(btrim(coalesce(p_email, '')));
begin
  if v_me is null or not public.studio_is_crew() then raise exception 'forbidden' using errcode = 'P0001'; end if;
  if v_email = '' then
    delete from public.studio_google_accounts where member_id = v_me;
    return;
  end if;
  if char_length(v_email) > 120 or v_email !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'bad_email' using errcode = 'P0001'; end if;
  insert into public.studio_google_accounts(member_id, email) values (v_me, v_email)
    on conflict (member_id) do update set email = excluded.email, updated_at = now();
end $$;
revoke all on function public.studio_set_google_email(text) from public, anon;
grant execute on function public.studio_set_google_email(text) to authenticated;
