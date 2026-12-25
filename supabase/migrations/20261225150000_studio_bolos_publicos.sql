-- D090: los bolos de la Agenda pueden salir en la pestaña Noches de DANZ Collective App, solo si un
-- administrador lo aprueba, y se sincronizan con el Google Calendar «DANZ Bolos». No se borra nada.

alter table public.studio_events
  add column if not exists updated_at timestamptz not null default now(),
  -- Pendiente: las dos vacías. Publicado: public_at con fecha. No se publica: solo public_reviewed_at.
  add column if not exists public_at timestamptz,
  add column if not exists public_reviewed_at timestamptz,
  add column if not exists gcal_event_id text check (gcal_event_id is null or char_length(gcal_event_id) <= 300),
  add column if not exists gcal_synced_at timestamptz,
  add column if not exists gcal_off boolean not null default false;
create unique index if not exists studio_events_gcal_idx on public.studio_events(gcal_event_id) where gcal_event_id is not null;
-- Los miembros no pueden escribir estas columnas: los permisos de studio_events van por columna (D061).

create or replace function public.studio_events_touch() returns trigger
language plpgsql set search_path = public as $$
begin
  -- updated_at cambia solo cuando cambia el evento, no cuando se apunta la sincronización.
  if row(new.title, new.kind, new.starts_at, new.ends_at, new.all_day, new.place)
     is distinct from row(old.title, old.kind, old.starts_at, old.ends_at, old.all_day, old.place)
     and new.updated_at is not distinct from old.updated_at then
    new.updated_at := now();
  end if;
  -- Si deja de ser un bolo, deja de ser público (habría que volver a aprobarlo) y sale del calendario de bolos.
  if new.kind <> 'bolo' then
    new.public_at := null;
    new.public_reviewed_at := null;
    new.gcal_event_id := null;
    new.gcal_synced_at := null;
    new.gcal_off := false;
  end if;
  -- Si en la app cambia de fecha, vuelve a salir en Google.
  if new.starts_at is distinct from old.starts_at and new.gcal_off and new.gcal_synced_at is not distinct from old.gcal_synced_at then
    new.gcal_off := false;
  end if;
  return new;
end $$;
drop trigger if exists studio_events_touch on public.studio_events;
create trigger studio_events_touch before update on public.studio_events
  for each row execute function public.studio_events_touch();

-- Solo un administrador decide si un bolo sale en la app pública.
create or replace function public.studio_publish_event(p_id uuid, p_public boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if public.studio_current_role() is distinct from 'admin' then raise exception 'forbidden' using errcode = '42501'; end if;
  update public.studio_events
    set public_at = case when p_public then coalesce(public_at, now()) end, public_reviewed_at = now()
    where id = p_id and kind = 'bolo';
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
end $$;
-- Clave para hablar con la otra app: se genera y vive en Supabase Vault (`studio_noches_token`), nunca en Git.
create or replace function public.studio_noches_token() returns text
language plpgsql security definer set search_path = public as $$
declare v text;
begin
  select decrypted_secret into v from vault.decrypted_secrets where name = 'studio_noches_token';
  return v;
end $$;
revoke all on function public.studio_noches_token() from public, anon, authenticated;
-- La clave de servicio conserva su permiso por defecto en Supabase; nadie más la lee.

revoke all on function public.studio_publish_event(uuid, boolean) from public, anon;
grant execute on function public.studio_publish_event(uuid, boolean) to authenticated;
