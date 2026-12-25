-- Tareas del colectivo (D086): qué, quién y para cuándo, a la vista de todos. Salen de una persona,
-- de un acuerdo de reunión o del acta del agente. Las misiones personales (studio_tasks) no cambian.
create table if not exists public.studio_shared_tasks (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 3 and 1000),
  owner_member_id uuid references public.studio_members(id) on delete set null,
  due_on date,
  done_at timestamptz,
  done_by uuid references public.studio_members(id) on delete set null,
  meeting_id uuid references public.studio_meetings(id) on delete set null,
  source text not null default 'persona' check (source in ('persona', 'acuerdo', 'acta')),
  touched boolean not null default false,
  created_by uuid references public.studio_members(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists studio_shared_tasks_abiertas_idx on public.studio_shared_tasks(owner_member_id, due_on) where done_at is null;
create index if not exists studio_shared_tasks_meeting_idx on public.studio_shared_tasks(meeting_id);

-- El responsable es del colectivo (nunca un VIP); quién la termina lo pone el servidor.
create or replace function public.studio_shared_task_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.owner_member_id is not null and (tg_op = 'INSERT' or new.owner_member_id is distinct from old.owner_member_id)
     and not exists (select 1 from public.studio_members where id = new.owner_member_id and active and role in ('admin', 'member')) then
    raise exception 'bad_owner' using errcode = 'P0001';
  end if;
  if tg_op = 'UPDATE' then
    new.updated_at := now();
    if public.studio_current_member() is not null then new.touched := true; end if;
    if (new.done_at is null) <> (old.done_at is null) then
      new.done_at := case when new.done_at is null then null else now() end;
      new.done_by := case when new.done_at is null then null else public.studio_current_member() end;
    else
      new.done_at := old.done_at;
    end if;
  end if;
  return new;
end $$;
revoke all on function public.studio_shared_task_guard() from public, anon, authenticated;
drop trigger if exists studio_shared_task_guard on public.studio_shared_tasks;
create trigger studio_shared_task_guard before insert or update on public.studio_shared_tasks
  for each row execute function public.studio_shared_task_guard();

alter table public.studio_shared_tasks enable row level security;
revoke all on public.studio_shared_tasks from anon, authenticated;
grant select, delete on public.studio_shared_tasks to authenticated;
grant insert (title, owner_member_id, due_on, created_by) on public.studio_shared_tasks to authenticated;
grant update (title, owner_member_id, due_on, done_at) on public.studio_shared_tasks to authenticated;
drop policy if exists studio_shared_tasks_read on public.studio_shared_tasks;
create policy studio_shared_tasks_read on public.studio_shared_tasks for select to authenticated using (public.studio_is_crew());
drop policy if exists studio_shared_tasks_insert on public.studio_shared_tasks;
create policy studio_shared_tasks_insert on public.studio_shared_tasks for insert to authenticated
  with check (public.studio_is_crew() and created_by = public.studio_current_member());
drop policy if exists studio_shared_tasks_update on public.studio_shared_tasks;
create policy studio_shared_tasks_update on public.studio_shared_tasks for update to authenticated
  using (public.studio_is_crew()) with check (public.studio_is_crew());
-- Borra quien la creó, su responsable o un administrador.
drop policy if exists studio_shared_tasks_delete on public.studio_shared_tasks;
create policy studio_shared_tasks_delete on public.studio_shared_tasks for delete to authenticated
  using (public.studio_is_crew() and (public.studio_current_member() in (created_by, owner_member_id) or public.studio_current_role() = 'admin'));

-- Los acuerdos de reunión crean una tarea del colectivo (antes, una misión personal).
alter table public.studio_meeting_actions add column if not exists shared_task_id uuid references public.studio_shared_tasks(id) on delete set null;

create or replace function public.studio_meeting_add_action(p_meeting uuid, p_point uuid, p_text text, p_owner uuid, p_due date default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_meeting public.studio_meetings; v_task uuid; v_action uuid; v_text text := btrim(coalesce(p_text, ''));
begin
  if not public.studio_is_crew() then raise exception 'forbidden' using errcode = 'P0001'; end if;
  if char_length(v_text) < 3 or char_length(v_text) > 1000 then raise exception 'bad_text' using errcode = 'P0001'; end if;
  select * into v_meeting from public.studio_meetings where id = p_meeting;
  if not found or v_meeting.status = 'cerrada' then raise exception 'not_open' using errcode = 'P0001'; end if;
  if p_owner is null then raise exception 'bad_owner' using errcode = 'P0001'; end if;
  if p_point is not null and not exists (select 1 from public.studio_meeting_points where id = p_point and meeting_id = p_meeting) then
    raise exception 'bad_point' using errcode = 'P0001';
  end if;
  if p_due is not null and (p_due < public.studio_today() or p_due > public.studio_today() + 365) then
    raise exception 'bad_due' using errcode = 'P0001';
  end if;
  insert into public.studio_shared_tasks(title, owner_member_id, due_on, meeting_id, source, created_by)
    values (v_text, p_owner, p_due, p_meeting, 'acuerdo', public.studio_current_member())
    returning id into v_task;
  insert into public.studio_meeting_actions(meeting_id, point_id, text, owner_member_id, due_on, shared_task_id, created_by)
    values (p_meeting, p_point, v_text, p_owner, p_due, v_task, public.studio_current_member())
    returning id into v_action;
  return v_action;
end $$;

create or replace function public.studio_meeting_remove_action(p_action uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_action public.studio_meeting_actions;
begin
  if not public.studio_is_crew() then raise exception 'forbidden' using errcode = 'P0001'; end if;
  select * into v_action from public.studio_meeting_actions where id = p_action;
  if not found or not public.studio_meeting_open(v_action.meeting_id) then raise exception 'not_open' using errcode = 'P0001'; end if;
  delete from public.studio_tasks where id = v_action.task_id and completed_at is null;
  delete from public.studio_shared_tasks where id = v_action.shared_task_id and done_at is null;
  delete from public.studio_meeting_actions where id = p_action;
end $$;

-- Portada real de cada lanzamiento (D086): imagen pequeña, reducida en el móvil antes de subirla.
alter table public.studio_releases add column if not exists cover_data text
  constraint studio_releases_cover_check check (cover_data is null or (cover_data ~ '^data:image/(jpeg|png|webp);base64,' and char_length(cover_data) <= 300000));
grant insert (cover_data), update (cover_data) on public.studio_releases to authenticated;
