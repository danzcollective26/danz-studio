-- Sello (D062): lanzamientos del sello DANZ con su fase, fecha, lista de tareas y enlaces.
-- Lo lleva sobre todo León (y Tomy), pero todo el colectivo lo ve y puede ayudar a marcar tareas.

create table if not exists public.studio_releases (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 1 and 120),
  artist text not null check (char_length(btrim(artist)) between 1 and 80),
  kind text not null default 'single' check (kind in ('single', 'ep', 'album', 'remix', 'recopilatorio')),
  catalog_no text check (catalog_no is null or catalog_no ~ '^[A-Z0-9-]{2,20}$'),
  stage text not null default 'idea' check (stage in ('idea', 'produccion', 'master', 'arte', 'distribucion', 'promo', 'publicado')),
  release_date date,
  owner_id uuid references public.studio_members(id) on delete set null,
  checklist jsonb not null default '[]'::jsonb check (jsonb_typeof(checklist) = 'array' and octet_length(checklist::text) < 8000),
  links jsonb not null default '{}'::jsonb check (jsonb_typeof(links) = 'object' and octet_length(links::text) < 2000),
  notes text check (notes is null or char_length(notes) <= 2000),
  created_by uuid references public.studio_members(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists studio_releases_date_idx on public.studio_releases(release_date);
create unique index if not exists studio_releases_catalog_idx on public.studio_releases(catalog_no) where catalog_no is not null;

alter table public.studio_releases enable row level security;
revoke all on public.studio_releases from anon, authenticated;
grant select on public.studio_releases to authenticated;
grant insert (id, title, artist, kind, catalog_no, stage, release_date, owner_id, checklist, links, notes, created_by) on public.studio_releases to authenticated;
grant update (title, artist, kind, catalog_no, stage, release_date, owner_id, checklist, links, notes, updated_at) on public.studio_releases to authenticated;
grant delete on public.studio_releases to authenticated;

create policy studio_releases_read on public.studio_releases for select to authenticated using (public.studio_is_crew());
create policy studio_releases_insert on public.studio_releases for insert to authenticated
  with check (public.studio_is_crew() and created_by = public.studio_current_member());
create policy studio_releases_update on public.studio_releases for update to authenticated
  using (public.studio_is_crew()) with check (public.studio_is_crew());
create policy studio_releases_delete on public.studio_releases for delete to authenticated
  using (created_by = public.studio_current_member() or public.studio_current_role() = 'admin');
