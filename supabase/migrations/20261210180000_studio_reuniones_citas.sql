-- Reuniones con cita (D067): se proponen con varias fechas, el colectivo vota, se fija
-- una y solo entonces se prepara. En la reunión, cada persona dice si está en el estudio
-- o en casa (con videollamada) y puede opinar en directo.

-- 1. Nuevo estado «propuesta» (votando fecha) y datos de la cita.
alter table public.studio_meetings drop constraint if exists studio_meetings_status_check;
alter table public.studio_meetings add constraint studio_meetings_status_check
  check (status in ('propuesta', 'preparada', 'en_curso', 'cerrada'));
alter table public.studio_meetings
  add column if not exists description text check (description is null or char_length(description) <= 600),
  add column if not exists mode text not null default 'mixta' check (mode in ('mixta', 'online', 'estudio')),
  add column if not exists room text,
  add column if not exists fixed_at timestamptz,
  add column if not exists started_by uuid references public.studio_members(id) on delete set null;

-- 2. Fechas propuestas y votos.
create table if not exists public.studio_meeting_options (
  id uuid primary key default gen_random_uuid(),
  meeting_id uuid not null references public.studio_meetings(id) on delete cascade,
  starts_at timestamptz not null,
  created_at timestamptz not null default now(),
  unique (meeting_id, starts_at)
);
create index if not exists studio_meeting_options_meeting_idx on public.studio_meeting_options(meeting_id, starts_at);

create table if not exists public.studio_meeting_votes (
  option_id uuid not null references public.studio_meeting_options(id) on delete cascade,
  meeting_id uuid not null references public.studio_meetings(id) on delete cascade,
  member_id uuid not null references public.studio_members(id) on delete cascade,
  answer text not null check (answer in ('si', 'quizas', 'no')),
  updated_at timestamptz not null default now(),
  primary key (option_id, member_id)
);
create index if not exists studio_meeting_votes_meeting_idx on public.studio_meeting_votes(meeting_id);

-- 3. Quién está y dónde (estudio o casa), con latido para saber si sigue conectado.
create table if not exists public.studio_meeting_presence (
  meeting_id uuid not null references public.studio_meetings(id) on delete cascade,
  member_id uuid not null references public.studio_members(id) on delete cascade,
  place text not null check (place in ('estudio', 'casa')),
  joined_at timestamptz not null default now(),
  last_seen timestamptz not null default now(),
  primary key (meeting_id, member_id)
);

-- 4. Opiniones en directo: comentario, de acuerdo, en contra, mano levantada o duda.
create table if not exists public.studio_meeting_live (
  id uuid primary key default gen_random_uuid(),
  meeting_id uuid not null references public.studio_meetings(id) on delete cascade,
  point_id uuid references public.studio_meeting_points(id) on delete set null,
  member_id uuid not null references public.studio_members(id) on delete cascade,
  kind text not null check (kind in ('comentario', 'acuerdo', 'desacuerdo', 'mano', 'duda')),
  body text check (body is null or char_length(body) <= 500),
  resolved_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists studio_meeting_live_meeting_idx on public.studio_meeting_live(meeting_id, created_at desc);

-- Proponer: 1 a 8 fechas. Con una sola fecha queda fijada directamente.
create or replace function public.studio_meeting_propose(p_title text, p_description text, p_place text, p_mode text, p_options timestamptz[])
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_me uuid := public.studio_current_member();
  v_id uuid;
  v_opts timestamptz[];
  v_title text := btrim(coalesce(p_title, ''));
begin
  if not public.studio_is_crew() then raise exception 'forbidden' using errcode = 'P0001'; end if;
  if char_length(v_title) < 1 or char_length(v_title) > 120 then raise exception 'bad_title' using errcode = 'P0001'; end if;
  if coalesce(p_mode, 'mixta') not in ('mixta', 'online', 'estudio') then raise exception 'bad_mode' using errcode = 'P0001'; end if;
  select array_agg(distinct o order by o) into v_opts from unnest(coalesce(p_options, '{}')) o where o is not null;
  if v_opts is null or array_length(v_opts, 1) < 1 or array_length(v_opts, 1) > 8 then raise exception 'bad_options' using errcode = 'P0001'; end if;
  if v_opts[1] < now() - interval '1 hour' or v_opts[array_length(v_opts, 1)] > now() + interval '180 days' then
    raise exception 'bad_options' using errcode = 'P0001';
  end if;
  if (select count(*) from public.studio_meetings where created_by = v_me and status = 'propuesta') >= 5 then
    raise exception 'too_many' using errcode = 'P0001';
  end if;
  insert into public.studio_meetings(title, description, place, mode, scheduled_at, status, room, created_by, fixed_at)
    values (v_title, nullif(left(btrim(coalesce(p_description, '')), 600), ''),
      case when p_mode = 'online' then null else nullif(left(btrim(coalesce(p_place, '')), 80), '') end,
      coalesce(p_mode, 'mixta'), v_opts[1],
      case when array_length(v_opts, 1) = 1 then 'preparada' else 'propuesta' end,
      'danz-reunion-' || substr(md5(gen_random_uuid()::text), 1, 12), v_me,
      case when array_length(v_opts, 1) = 1 then now() end)
    returning id into v_id;
  insert into public.studio_meeting_options(meeting_id, starts_at) select v_id, o from unnest(v_opts) o;
  -- Quien propone, de entrada, puede en todas las fechas que ha puesto.
  insert into public.studio_meeting_votes(option_id, meeting_id, member_id, answer)
    select id, v_id, v_me, 'si' from public.studio_meeting_options where meeting_id = v_id;
  return v_id;
end $$;

-- Votar una fecha: me viene bien / si hace falta / no puedo.
create or replace function public.studio_meeting_vote(p_option uuid, p_answer text) returns void
language plpgsql security definer set search_path = public as $$
declare v_meeting uuid;
begin
  if not public.studio_is_crew() then raise exception 'forbidden' using errcode = 'P0001'; end if;
  if p_answer not in ('si', 'quizas', 'no') then raise exception 'bad_answer' using errcode = 'P0001'; end if;
  select o.meeting_id into v_meeting from public.studio_meeting_options o
    join public.studio_meetings m on m.id = o.meeting_id where o.id = p_option and m.status = 'propuesta';
  if v_meeting is null then raise exception 'not_voting' using errcode = 'P0001'; end if;
  insert into public.studio_meeting_votes(option_id, meeting_id, member_id, answer)
    values (p_option, v_meeting, public.studio_current_member(), p_answer)
    on conflict (option_id, member_id) do update set answer = excluded.answer, updated_at = now();
end $$;

-- Fijar la fecha: quien la propuso o un admin.
create or replace function public.studio_meeting_fix(p_meeting uuid, p_option uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_m public.studio_meetings; v_at timestamptz;
begin
  if not public.studio_is_crew() then raise exception 'forbidden' using errcode = 'P0001'; end if;
  select * into v_m from public.studio_meetings where id = p_meeting for update;
  if not found or v_m.status <> 'propuesta' then raise exception 'not_voting' using errcode = 'P0001'; end if;
  if v_m.created_by is distinct from public.studio_current_member() and public.studio_current_role() <> 'admin' then
    raise exception 'forbidden' using errcode = 'P0001';
  end if;
  select starts_at into v_at from public.studio_meeting_options where id = p_option and meeting_id = p_meeting;
  if v_at is null then raise exception 'bad_options' using errcode = 'P0001'; end if;
  update public.studio_meetings set status = 'preparada', scheduled_at = v_at, fixed_at = now() where id = p_meeting;
end $$;

-- Entrar a la reunión (o marcar a alguien que está en el estudio sin móvil). Sirve de latido.
create or replace function public.studio_meeting_join(p_meeting uuid, p_place text, p_member uuid default null) returns void
language plpgsql security definer set search_path = public as $$
declare v_me uuid := public.studio_current_member(); v_who uuid := coalesce(p_member, public.studio_current_member());
begin
  if not public.studio_is_crew() then raise exception 'forbidden' using errcode = 'P0001'; end if;
  if p_place not in ('estudio', 'casa') then raise exception 'bad_place' using errcode = 'P0001'; end if;
  -- A otra persona solo se la puede marcar «en el estudio» (la estás viendo); «en casa» lo dice cada cual.
  if v_who <> v_me and p_place <> 'estudio' then raise exception 'forbidden' using errcode = 'P0001'; end if;
  if not exists (select 1 from public.studio_members where id = v_who and active and role in ('admin', 'member')) then
    raise exception 'bad_owner' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.studio_meetings where id = p_meeting and status = 'en_curso') then
    raise exception 'not_running' using errcode = 'P0001';
  end if;
  insert into public.studio_meeting_presence(meeting_id, member_id, place)
    values (p_meeting, v_who, p_place)
    on conflict (meeting_id, member_id) do update
      set place = case when v_who = v_me then excluded.place else studio_meeting_presence.place end, last_seen = now();
  update public.studio_meetings set attendees = attendees || v_who where id = p_meeting and not (v_who = any(attendees));
end $$;

-- Salir o desmarcar: deja de contar como presente ahora (el acta conserva que estuvo).
create or replace function public.studio_meeting_leave(p_meeting uuid, p_member uuid default null) returns void
language plpgsql security definer set search_path = public as $$
declare v_who uuid := coalesce(p_member, public.studio_current_member());
begin
  if not public.studio_is_crew() then raise exception 'forbidden' using errcode = 'P0001'; end if;
  if v_who <> public.studio_current_member()
     and coalesce((select place from public.studio_meeting_presence where meeting_id = p_meeting and member_id = v_who), 'casa') <> 'estudio' then
    raise exception 'forbidden' using errcode = 'P0001';
  end if;
  delete from public.studio_meeting_presence where meeting_id = p_meeting and member_id = v_who;
  if v_who <> public.studio_current_member() then
    update public.studio_meetings set attendees = array_remove(attendees, v_who) where id = p_meeting and status = 'en_curso';
  end if;
end $$;

-- Empezar: además de lo de antes, guarda quién la empieza (para avisar a los de casa).
create or replace function public.studio_meeting_start(p_meeting uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_point uuid; v_me uuid := public.studio_current_member();
begin
  if not public.studio_is_crew() then raise exception 'forbidden' using errcode = 'P0001'; end if;
  perform 1 from public.studio_meetings where id = p_meeting and status = 'preparada' for update;
  if not found then raise exception 'not_ready' using errcode = 'P0001'; end if;
  select id into v_point from public.studio_meeting_points
    where meeting_id = p_meeting and status = 'pendiente' order by position, created_at limit 1;
  update public.studio_meeting_points set started_at = now() where id = v_point;
  update public.studio_meetings set status = 'en_curso', started_at = now(), current_point = v_point, started_by = v_me,
    room = coalesce(room, 'danz-reunion-' || substr(md5(gen_random_uuid()::text), 1, 12)),
    attendees = case when v_me = any(attendees) then attendees else attendees || v_me end
    where id = p_meeting;
end $$;

-- Permisos.
alter table public.studio_meeting_options enable row level security;
alter table public.studio_meeting_votes enable row level security;
alter table public.studio_meeting_presence enable row level security;
alter table public.studio_meeting_live enable row level security;
revoke all on public.studio_meeting_options, public.studio_meeting_votes, public.studio_meeting_presence, public.studio_meeting_live from anon, authenticated;
grant select on public.studio_meeting_options, public.studio_meeting_votes, public.studio_meeting_presence, public.studio_meeting_live to authenticated;
grant insert (id, meeting_id, point_id, member_id, kind, body) on public.studio_meeting_live to authenticated;
grant update (resolved_at) on public.studio_meeting_live to authenticated;
grant delete on public.studio_meeting_live to authenticated;
grant update (title, scheduled_at, place, attendees, description) on public.studio_meetings to authenticated;

create policy studio_options_read on public.studio_meeting_options for select to authenticated using (public.studio_is_crew());
create policy studio_votes_read on public.studio_meeting_votes for select to authenticated using (public.studio_is_crew());
create policy studio_presence_read on public.studio_meeting_presence for select to authenticated using (public.studio_is_crew());
create policy studio_live_read on public.studio_meeting_live for select to authenticated using (public.studio_is_crew());
create policy studio_live_insert on public.studio_meeting_live for insert to authenticated
  with check (public.studio_is_crew() and member_id = public.studio_current_member()
    and exists (select 1 from public.studio_meetings where id = meeting_id and status = 'en_curso'));
-- Bajar una mano levantada («ya ha hablado»): cualquiera del colectivo mientras dura la reunión.
create policy studio_live_update on public.studio_meeting_live for update to authenticated
  using (public.studio_is_crew() and exists (select 1 from public.studio_meetings where id = meeting_id and status = 'en_curso'));
create policy studio_live_delete on public.studio_meeting_live for delete to authenticated
  using (member_id = public.studio_current_member());

-- Borrar: una reunión que no ha empezado (propuesta o preparada), su autor o un admin.
drop policy if exists studio_meetings_delete on public.studio_meetings;
create policy studio_meetings_delete on public.studio_meetings for delete to authenticated
  using (status in ('propuesta', 'preparada') and (created_by = public.studio_current_member() or public.studio_current_role() = 'admin'));

revoke all on function public.studio_meeting_propose(text, text, text, text, timestamptz[]), public.studio_meeting_vote(uuid, text),
  public.studio_meeting_fix(uuid, uuid), public.studio_meeting_join(uuid, text, uuid), public.studio_meeting_leave(uuid, uuid) from public, anon;
grant execute on function public.studio_meeting_propose(text, text, text, text, timestamptz[]), public.studio_meeting_vote(uuid, text),
  public.studio_meeting_fix(uuid, uuid), public.studio_meeting_join(uuid, text, uuid), public.studio_meeting_leave(uuid, uuid) to authenticated;
