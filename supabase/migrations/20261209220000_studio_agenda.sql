-- Agenda del colectivo (D061): bolos, fiestas, entregas, sesiones y lanzamientos.
-- Cada miembro responde si va. Las reuniones viven en su propia tabla y la app las mezcla aquí.

create table if not exists public.studio_events (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 1 and 120),
  kind text not null default 'otro' check (kind in ('bolo', 'fiesta', 'entrega', 'sesion', 'lanzamiento', 'viaje', 'otro')),
  starts_at timestamptz not null,
  ends_at timestamptz,
  all_day boolean not null default false,
  place text check (place is null or char_length(place) <= 80),
  notes text check (notes is null or char_length(notes) <= 1000),
  created_by uuid references public.studio_members(id) on delete set null,
  created_at timestamptz not null default now(),
  check (ends_at is null or ends_at >= starts_at)
);
create index if not exists studio_events_starts_idx on public.studio_events(starts_at);

create table if not exists public.studio_event_rsvps (
  event_id uuid not null references public.studio_events(id) on delete cascade,
  member_id uuid not null references public.studio_members(id) on delete cascade,
  answer text not null check (answer in ('voy', 'quizas', 'no')),
  updated_at timestamptz not null default now(),
  primary key (event_id, member_id)
);

alter table public.studio_events enable row level security;
alter table public.studio_event_rsvps enable row level security;
revoke all on public.studio_events, public.studio_event_rsvps from anon, authenticated;

grant select on public.studio_events, public.studio_event_rsvps to authenticated;
grant insert (id, title, kind, starts_at, ends_at, all_day, place, notes, created_by) on public.studio_events to authenticated;
grant update (title, kind, starts_at, ends_at, all_day, place, notes) on public.studio_events to authenticated;
grant delete on public.studio_events to authenticated;
grant insert (event_id, member_id, answer), update (answer, updated_at), delete on public.studio_event_rsvps to authenticated;

create policy studio_events_read on public.studio_events for select to authenticated using (public.studio_is_crew());
create policy studio_events_insert on public.studio_events for insert to authenticated
  with check (public.studio_is_crew() and created_by = public.studio_current_member());
create policy studio_events_update on public.studio_events for update to authenticated
  using (created_by = public.studio_current_member() or public.studio_current_role() = 'admin');
create policy studio_events_delete on public.studio_events for delete to authenticated
  using (created_by = public.studio_current_member() or public.studio_current_role() = 'admin');

create policy studio_rsvps_read on public.studio_event_rsvps for select to authenticated using (public.studio_is_crew());
create policy studio_rsvps_insert on public.studio_event_rsvps for insert to authenticated
  with check (public.studio_is_crew() and member_id = public.studio_current_member());
create policy studio_rsvps_update on public.studio_event_rsvps for update to authenticated
  using (member_id = public.studio_current_member()) with check (member_id = public.studio_current_member());
create policy studio_rsvps_delete on public.studio_event_rsvps for delete to authenticated
  using (member_id = public.studio_current_member());
