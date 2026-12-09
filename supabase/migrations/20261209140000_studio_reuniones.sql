-- Reuniones (D030, D057): orden del día (a menudo desde la mesa), temporizador por punto,
-- acuerdos y responsables. Cada acuerdo con responsable se convierte en una misión suya.
-- Cualquier miembro puede preparar y llevar una reunión; una reunión cerrada ya no se toca.

create table if not exists public.studio_meetings (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 1 and 120),
  scheduled_at timestamptz not null,
  place text check (place is null or char_length(place) <= 80),
  status text not null default 'preparada' check (status in ('preparada', 'en_curso', 'cerrada')),
  current_point uuid,
  attendees uuid[] not null default '{}',
  summary text check (summary is null or char_length(summary) <= 4000),
  started_at timestamptz,
  ended_at timestamptz,
  created_by uuid references public.studio_members(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists studio_meetings_scheduled_idx on public.studio_meetings(scheduled_at desc);

create table if not exists public.studio_meeting_points (
  id uuid primary key default gen_random_uuid(),
  meeting_id uuid not null references public.studio_meetings(id) on delete cascade,
  position integer not null default 0,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  board_item_id uuid references public.studio_board_items(id) on delete set null,
  minutes integer not null default 10 check (minutes between 1 and 90),
  status text not null default 'pendiente' check (status in ('pendiente', 'hablado', 'aplazado')),
  outcome text check (outcome is null or char_length(outcome) <= 1500),
  started_at timestamptz,
  ended_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists studio_meeting_points_meeting_idx on public.studio_meeting_points(meeting_id, position);

create table if not exists public.studio_meeting_actions (
  id uuid primary key default gen_random_uuid(),
  meeting_id uuid not null references public.studio_meetings(id) on delete cascade,
  point_id uuid references public.studio_meeting_points(id) on delete set null,
  text text not null check (char_length(btrim(text)) between 3 and 200),
  owner_member_id uuid not null references public.studio_members(id) on delete cascade,
  due_on date,
  task_id uuid references public.studio_tasks(id) on delete set null,
  created_by uuid references public.studio_members(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists studio_meeting_actions_meeting_idx on public.studio_meeting_actions(meeting_id, created_at);

create or replace function public.studio_is_crew() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.studio_current_role() in ('admin', 'member'), false)
$$;

create or replace function public.studio_meeting_open(p_meeting uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.studio_meetings where id = p_meeting and status <> 'cerrada')
$$;

-- Empezar: marca la hora y arranca el primer punto pendiente.
create or replace function public.studio_meeting_start(p_meeting uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_point uuid;
begin
  if not public.studio_is_crew() then raise exception 'forbidden' using errcode = 'P0001'; end if;
  perform 1 from public.studio_meetings where id = p_meeting and status = 'preparada' for update;
  if not found then raise exception 'not_ready' using errcode = 'P0001'; end if;
  select id into v_point from public.studio_meeting_points
    where meeting_id = p_meeting and status = 'pendiente' order by position, created_at limit 1;
  update public.studio_meeting_points set started_at = now() where id = v_point;
  update public.studio_meetings set status = 'en_curso', started_at = now(), current_point = v_point,
    attendees = case when public.studio_current_member() = any(attendees) then attendees
                     else attendees || public.studio_current_member() end
    where id = p_meeting;
end $$;

-- Pasar al siguiente punto: el actual queda «hablado» o «aplazado» y empieza el siguiente pendiente.
create or replace function public.studio_meeting_advance(p_meeting uuid, p_status text default 'hablado') returns uuid
language plpgsql security definer set search_path = public as $$
declare v_meeting public.studio_meetings; v_next uuid;
begin
  if not public.studio_is_crew() then raise exception 'forbidden' using errcode = 'P0001'; end if;
  if p_status not in ('hablado', 'aplazado') then raise exception 'bad_status' using errcode = 'P0001'; end if;
  select * into v_meeting from public.studio_meetings where id = p_meeting for update;
  if not found or v_meeting.status <> 'en_curso' then raise exception 'not_running' using errcode = 'P0001'; end if;
  if v_meeting.current_point is not null then
    update public.studio_meeting_points set status = p_status, ended_at = now() where id = v_meeting.current_point;
  end if;
  select id into v_next from public.studio_meeting_points
    where meeting_id = p_meeting and status = 'pendiente' and id is distinct from v_meeting.current_point
    order by position, created_at limit 1;
  if v_next is not null then update public.studio_meeting_points set started_at = now() where id = v_next; end if;
  update public.studio_meetings set current_point = v_next where id = p_meeting;
  return v_next;
end $$;

-- Cerrar: guarda el resumen; los puntos sin tratar quedan aplazados.
create or replace function public.studio_meeting_close(p_meeting uuid, p_summary text default null) returns void
language plpgsql security definer set search_path = public as $$
declare v_meeting public.studio_meetings;
begin
  if not public.studio_is_crew() then raise exception 'forbidden' using errcode = 'P0001'; end if;
  select * into v_meeting from public.studio_meetings where id = p_meeting for update;
  if not found or v_meeting.status = 'cerrada' then raise exception 'not_open' using errcode = 'P0001'; end if;
  if v_meeting.current_point is not null then
    update public.studio_meeting_points set status = 'hablado', ended_at = now() where id = v_meeting.current_point;
  end if;
  update public.studio_meeting_points set status = 'aplazado' where meeting_id = p_meeting and status = 'pendiente';
  update public.studio_meetings set status = 'cerrada', ended_at = now(), current_point = null,
    started_at = coalesce(started_at, now()), summary = nullif(btrim(coalesce(p_summary, '')), '') where id = p_meeting;
end $$;

-- Acuerdo con responsable: queda en el acta y le llega como misión.
create or replace function public.studio_meeting_add_action(p_meeting uuid, p_point uuid, p_text text, p_owner uuid, p_due date default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_meeting public.studio_meetings; v_task uuid; v_action uuid; v_text text := btrim(coalesce(p_text, ''));
begin
  if not public.studio_is_crew() then raise exception 'forbidden' using errcode = 'P0001'; end if;
  if char_length(v_text) < 3 or char_length(v_text) > 200 then raise exception 'bad_text' using errcode = 'P0001'; end if;
  select * into v_meeting from public.studio_meetings where id = p_meeting;
  if not found or v_meeting.status = 'cerrada' then raise exception 'not_open' using errcode = 'P0001'; end if;
  if not exists (select 1 from public.studio_members where id = p_owner and active and role in ('admin', 'member')) then
    raise exception 'bad_owner' using errcode = 'P0001';
  end if;
  if p_point is not null and not exists (select 1 from public.studio_meeting_points where id = p_point and meeting_id = p_meeting) then
    raise exception 'bad_point' using errcode = 'P0001';
  end if;
  if p_due is not null and (p_due < public.studio_today() or p_due > public.studio_today() + 365) then
    raise exception 'bad_due' using errcode = 'P0001';
  end if;
  insert into public.studio_tasks(member_id, title, intro, steps, sort)
    values (p_owner, left(v_text, 120),
      format('Acordado en la reunión «%s» (%s)%s.', v_meeting.title, to_char(v_meeting.scheduled_at at time zone 'Europe/Madrid', 'DD/MM/YYYY'),
        case when p_due is null then '' else format('. Para el %s', to_char(p_due, 'DD/MM')) end),
      jsonb_build_array(jsonb_build_object('title', left(v_text, 120), 'text', 'Márcalo cuando esté hecho. Si se complica, cuéntalo en la mesa.')),
      100)
    returning id into v_task;
  insert into public.studio_meeting_actions(meeting_id, point_id, text, owner_member_id, due_on, task_id, created_by)
    values (p_meeting, p_point, v_text, p_owner, p_due, v_task, public.studio_current_member())
    returning id into v_action;
  return v_action;
end $$;

-- Quitar un acuerdo puesto por error (mientras la reunión está abierta). Si la misión no está hecha, se quita también.
create or replace function public.studio_meeting_remove_action(p_action uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_action public.studio_meeting_actions;
begin
  if not public.studio_is_crew() then raise exception 'forbidden' using errcode = 'P0001'; end if;
  select * into v_action from public.studio_meeting_actions where id = p_action;
  if not found or not public.studio_meeting_open(v_action.meeting_id) then raise exception 'not_open' using errcode = 'P0001'; end if;
  delete from public.studio_tasks where id = v_action.task_id and completed_at is null;
  delete from public.studio_meeting_actions where id = p_action;
end $$;

-- Permisos: el colectivo (no los VIP) ve y prepara reuniones; cerradas no se editan.
alter table public.studio_meetings enable row level security;
alter table public.studio_meeting_points enable row level security;
alter table public.studio_meeting_actions enable row level security;
revoke all on public.studio_meetings, public.studio_meeting_points, public.studio_meeting_actions from anon, authenticated;

grant select on public.studio_meetings, public.studio_meeting_points, public.studio_meeting_actions to authenticated;
grant insert (id, title, scheduled_at, place, created_by) on public.studio_meetings to authenticated;
grant update (title, scheduled_at, place, attendees) on public.studio_meetings to authenticated;
grant delete on public.studio_meetings to authenticated;
grant insert (id, meeting_id, position, title, board_item_id, minutes) on public.studio_meeting_points to authenticated;
grant update (position, title, minutes, outcome) on public.studio_meeting_points to authenticated;
grant delete on public.studio_meeting_points to authenticated;

create policy studio_meetings_read on public.studio_meetings for select to authenticated using (public.studio_is_crew());
create policy studio_meetings_insert on public.studio_meetings for insert to authenticated
  with check (public.studio_is_crew() and created_by = public.studio_current_member());
create policy studio_meetings_update on public.studio_meetings for update to authenticated
  using (public.studio_is_crew() and status <> 'cerrada') with check (status <> 'cerrada');
-- Borrar: solo una reunión que no ha empezado, y su autor o un admin.
create policy studio_meetings_delete on public.studio_meetings for delete to authenticated
  using (status = 'preparada' and (created_by = public.studio_current_member() or public.studio_current_role() = 'admin'));

create policy studio_points_read on public.studio_meeting_points for select to authenticated using (public.studio_is_crew());
create policy studio_points_insert on public.studio_meeting_points for insert to authenticated
  with check (public.studio_is_crew() and public.studio_meeting_open(meeting_id));
create policy studio_points_update on public.studio_meeting_points for update to authenticated
  using (public.studio_is_crew() and public.studio_meeting_open(meeting_id)) with check (public.studio_meeting_open(meeting_id));
create policy studio_points_delete on public.studio_meeting_points for delete to authenticated
  using (public.studio_is_crew() and public.studio_meeting_open(meeting_id) and status = 'pendiente' and started_at is null);

create policy studio_actions_read on public.studio_meeting_actions for select to authenticated using (public.studio_is_crew());

revoke all on function public.studio_is_crew(), public.studio_meeting_open(uuid), public.studio_meeting_start(uuid),
  public.studio_meeting_advance(uuid, text), public.studio_meeting_close(uuid, text),
  public.studio_meeting_add_action(uuid, uuid, text, uuid, date), public.studio_meeting_remove_action(uuid) from public, anon;
grant execute on function public.studio_is_crew(), public.studio_meeting_open(uuid), public.studio_meeting_start(uuid),
  public.studio_meeting_advance(uuid, text), public.studio_meeting_close(uuid, text),
  public.studio_meeting_add_action(uuid, uuid, text, uuid, date), public.studio_meeting_remove_action(uuid) to authenticated;
