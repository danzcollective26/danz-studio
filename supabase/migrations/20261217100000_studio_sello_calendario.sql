-- D081: los lanzamientos del sello se sincronizan con el Google Calendar del colectivo
-- (danzcollectiveapp@gmail.com, calendario «DANZ Sello») en los dos sentidos. Un Apps Script
-- de esa cuenta habla con la función `calendario` cada 10 minutos. No se borra nada.

alter table public.studio_releases
  add column if not exists gcal_event_id text check (gcal_event_id is null or char_length(gcal_event_id) <= 300),
  add column if not exists gcal_synced_at timestamptz,
  add column if not exists gcal_off boolean not null default false;

-- updated_at cambia solo cuando cambia el lanzamiento, no cuando se apunta la sincronización.
create or replace function public.studio_releases_touch() returns trigger
language plpgsql set search_path = public as $$
begin
  if row(new.title, new.artist, new.kind, new.catalog_no, new.stage, new.release_date, new.owner_id, new.checklist, new.links, new.notes)
     is distinct from row(old.title, old.artist, old.kind, old.catalog_no, old.stage, old.release_date, old.owner_id, old.checklist, old.links, old.notes)
     and new.updated_at is not distinct from old.updated_at then
    new.updated_at := now();
  end if;
  -- Si en la app vuelve a tener fecha, vuelve a salir en Google.
  if new.release_date is distinct from old.release_date and new.gcal_off and new.gcal_synced_at is not distinct from old.gcal_synced_at then
    new.gcal_off := false;
  end if;
  return new;
end $$;
drop trigger if exists studio_releases_touch on public.studio_releases;
create trigger studio_releases_touch before update on public.studio_releases
  for each row execute function public.studio_releases_touch();
