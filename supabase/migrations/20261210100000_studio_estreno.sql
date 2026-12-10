-- Estreno (D063): modo pruebas de las primeras semanas, llamadas del colectivo y apoyos en la Mesa.
-- Privacidad: al administrador le llegan las opiniones que cada uno deja y qué secciones se usan.
-- Nunca las conversaciones con el agente personal ni las notas «solo para mí».

-- 1. Opiniones y errores.
create table if not exists public.studio_feedback (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.studio_members(id) on delete cascade,
  kind text not null default 'opinion' check (kind in ('opinion', 'error')),
  body text not null check (char_length(btrim(body)) between 1 and 1500),
  screen text check (screen is null or char_length(screen) <= 40),
  mood text check (mood is null or mood in ('bien', 'regular', 'mal')),
  created_at timestamptz not null default now()
);
create index if not exists studio_feedback_created_idx on public.studio_feedback(created_at desc);

alter table public.studio_feedback enable row level security;
revoke all on public.studio_feedback from anon, authenticated;
grant select on public.studio_feedback to authenticated;
grant insert (member_id, kind, body, screen, mood) on public.studio_feedback to authenticated;
create policy studio_feedback_read on public.studio_feedback for select to authenticated
  using (member_id = public.studio_current_member() or public.studio_current_role() = 'admin');
create policy studio_feedback_insert on public.studio_feedback for insert to authenticated
  with check (public.studio_is_crew() and member_id = public.studio_current_member());

-- 2. Uso por secciones: un contador por persona, día y pantalla. Solo lo ve el administrador.
create table if not exists public.studio_activity (
  member_id uuid not null references public.studio_members(id) on delete cascade,
  day date not null,
  screen text not null check (screen ~ '^[a-z_]{1,24}$'),
  visits integer not null default 1 check (visits >= 0),
  last_at timestamptz not null default now(),
  primary key (member_id, day, screen)
);
alter table public.studio_activity enable row level security;
revoke all on public.studio_activity from anon, authenticated;
grant select on public.studio_activity to authenticated;
create policy studio_activity_read on public.studio_activity for select to authenticated
  using (public.studio_current_role() = 'admin');

create or replace function public.studio_track(p_screen text) returns void
language plpgsql security definer set search_path = public as $$
declare v_member uuid := public.studio_current_member();
begin
  if v_member is null or not public.studio_is_crew() then return; end if;
  if p_screen is null or p_screen !~ '^[a-z_]{1,24}$' then return; end if;
  insert into public.studio_activity(member_id, day, screen)
  values (v_member, (now() at time zone 'Europe/Madrid')::date, p_screen)
  on conflict (member_id, day, screen) do update
    set visits = least(public.studio_activity.visits + 1, 10000), last_at = now();
end $$;
revoke all on function public.studio_track(text) from public, anon;
grant execute on function public.studio_track(text) to authenticated;

-- Panel del estreno: una fila por miembro con lo justo para saber cómo va (solo admin).
create or replace function public.studio_estreno() returns table (
  member_id uuid, display_name text, entered boolean, letter_seen boolean,
  tasks_done integer, tasks_total integer, last_seen timestamptz, screens jsonb, notes integer, feedback integer
)
language plpgsql stable security definer set search_path = public as $$
begin
  if public.studio_current_role() is distinct from 'admin' then
    raise exception 'forbidden' using errcode = 'P0001';
  end if;
  return query
  select m.id, m.display_name,
    exists (select 1 from public.studio_member_logins l where l.member_id = m.id),
    coalesce((select w.seen_at is not null from public.studio_welcome_letters w where w.member_id = m.id), false),
    (select count(*)::int from public.studio_tasks t where t.member_id = m.id and t.completed_at is not null),
    (select count(*)::int from public.studio_tasks t where t.member_id = m.id),
    (select max(a.last_at) from public.studio_activity a where a.member_id = m.id),
    coalesce((select jsonb_object_agg(s.screen, s.total) from (
      select a.screen, sum(a.visits)::int as total from public.studio_activity a
      where a.member_id = m.id and a.day > (now() at time zone 'Europe/Madrid')::date - 7
      group by a.screen) s), '{}'::jsonb),
    -- Solo se cuentan notas públicas: las privadas y «solo para mí» no se asoman aquí.
    (select count(*)::int from public.studio_notes n where n.member_id = m.id and n.visibility = 'publica'),
    (select count(*)::int from public.studio_feedback f where f.member_id = m.id and f.kind = 'opinion')
  from public.studio_members m
  where m.active and m.role in ('admin', 'member')
  order by m.display_name;
end $$;
revoke all on function public.studio_estreno() from public, anon;
grant execute on function public.studio_estreno() to authenticated;

-- 3. Llamadas del colectivo: una sala con nombre difícil de adivinar, abierta por un miembro.
create table if not exists public.studio_calls (
  id uuid primary key default gen_random_uuid(),
  started_by uuid not null references public.studio_members(id) on delete cascade,
  kind text not null default 'video' check (kind in ('voz', 'video')),
  topic text check (topic is null or char_length(topic) <= 80),
  meeting_id uuid references public.studio_meetings(id) on delete set null,
  room text not null default ('DANZStudio-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 20)),
  started_at timestamptz not null default now(),
  ended_at timestamptz
);
create index if not exists studio_calls_started_idx on public.studio_calls(started_at desc);
alter table public.studio_calls enable row level security;
revoke all on public.studio_calls from anon, authenticated;
grant select on public.studio_calls to authenticated;
grant insert (id, started_by, kind, topic, meeting_id) on public.studio_calls to authenticated;
grant update (ended_at) on public.studio_calls to authenticated;
create policy studio_calls_read on public.studio_calls for select to authenticated using (public.studio_is_crew());
create policy studio_calls_insert on public.studio_calls for insert to authenticated
  with check (public.studio_is_crew() and started_by = public.studio_current_member());
-- Colgar para todos: quien la abrió o un admin.
create policy studio_calls_end on public.studio_calls for update to authenticated
  using (started_by = public.studio_current_member() or public.studio_current_role() = 'admin')
  with check (started_by = public.studio_current_member() or public.studio_current_role() = 'admin');

-- 4. Apoyos en la Mesa: un «me mola» por persona e idea.
create table if not exists public.studio_board_votes (
  item_id uuid not null references public.studio_board_items(id) on delete cascade,
  member_id uuid not null references public.studio_members(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (item_id, member_id)
);
alter table public.studio_board_votes enable row level security;
revoke all on public.studio_board_votes from anon, authenticated;
grant select, delete on public.studio_board_votes to authenticated;
grant insert (item_id, member_id) on public.studio_board_votes to authenticated;
create policy studio_votes_read on public.studio_board_votes for select to authenticated using (public.studio_is_crew());
create policy studio_votes_insert on public.studio_board_votes for insert to authenticated
  with check (public.studio_is_crew() and member_id = public.studio_current_member());
create policy studio_votes_delete on public.studio_board_votes for delete to authenticated
  using (member_id = public.studio_current_member());
