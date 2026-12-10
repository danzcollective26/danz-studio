-- D064: comunicados que piden respuesta (Enterado o test de un toque) con plazo y penalización,
-- y copias de seguridad nocturnas.

-- 1. Comunicados con respuesta.
alter table public.studio_announcements
  add column if not exists options text[] check (options is null or (array_length(options, 1) between 2 and 6)),
  add column if not exists deadline timestamptz,
  add column if not exists penalty boolean not null default false,
  add column if not exists penalized_at timestamptz;
alter table public.studio_announcements drop constraint if exists studio_announcements_penalty_check;
alter table public.studio_announcements add constraint studio_announcements_penalty_check
  check (not penalty or deadline is not null);
alter table public.studio_announcement_reads add column if not exists answer smallint check (answer is null or answer between 0 and 5);

grant insert (id, options, deadline, penalty) on public.studio_announcements to authenticated;

-- Opciones razonables y penalización solo de admins (se comprueba al crear).
create or replace function public.studio_announcement_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.penalty and public.studio_current_role() is distinct from 'admin' then
    raise exception 'penalty_admin_only' using errcode = 'P0001';
  end if;
  if new.options is not null and exists (select 1 from unnest(new.options) o where char_length(btrim(o)) not between 1 and 60) then
    raise exception 'bad_options' using errcode = 'P0001';
  end if;
  if new.deadline is not null and new.deadline < now() + interval '30 minutes' then
    raise exception 'deadline_too_soon' using errcode = 'P0001';
  end if;
  new.penalized_at := null;
  return new;
end $$;
drop trigger if exists studio_announcement_guard on public.studio_announcements;
create trigger studio_announcement_guard before insert on public.studio_announcements
  for each row execute function public.studio_announcement_guard();

-- Responder una opción: cuenta como leído. Se puede cambiar hasta el plazo.
create or replace function public.studio_announcement_answer(p_announcement uuid, p_option integer) returns void
language plpgsql security definer set search_path = public as $$
declare v_member uuid := public.studio_current_member(); v_a public.studio_announcements;
begin
  if v_member is null or not public.studio_is_crew() then raise exception 'forbidden' using errcode = 'P0001'; end if;
  select * into v_a from public.studio_announcements where id = p_announcement;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  if v_a.options is null or p_option is null or p_option < 0 or p_option >= array_length(v_a.options, 1) then
    raise exception 'bad_option' using errcode = 'P0001';
  end if;
  if v_a.deadline is not null and now() > v_a.deadline then raise exception 'closed' using errcode = 'P0001'; end if;
  insert into public.studio_announcement_reads(announcement_id, member_id, read_at, answer)
    values (p_announcement, v_member, now(), p_option)
    on conflict (announcement_id, member_id) do update
      set answer = excluded.answer, read_at = coalesce(studio_announcement_reads.read_at, now());
end $$;
revoke all on function public.studio_announcement_answer(uuid, integer) from public, anon;
grant execute on function public.studio_announcement_answer(uuid, integer) to authenticated;

-- Penalización: pasado el plazo, −1 punto a quien no respondió (o no confirmó). Una sola vez por comunicado.
alter table public.studio_trust_events drop constraint if exists studio_trust_events_kind_check;
alter table public.studio_trust_events add constraint studio_trust_events_kind_check
  check (kind in ('a_tiempo', 'retraso', 'cuota', 'ajuste', 'comunicado'));
alter table public.studio_trust_events add column if not exists announcement_id uuid references public.studio_announcements(id) on delete set null;

create or replace function public.studio_penalize_overdue() returns integer
language plpgsql security definer set search_path = public as $$
declare v_a record; v_n integer := 0; v_rows integer;
begin
  for v_a in
    select id, author_id, title, options from public.studio_announcements
    where penalty and penalized_at is null and deadline < now()
    for update skip locked
  loop
    insert into public.studio_trust_events(member_id, points, kind, reason, announcement_id)
    select m.id, -1, 'comunicado', left(format('Sin responder a tiempo: %s', v_a.title), 200), v_a.id
    from public.studio_members m
    where m.active and m.role in ('admin', 'member') and m.id <> v_a.author_id
      and not exists (
        select 1 from public.studio_announcement_reads r
        where r.announcement_id = v_a.id and r.member_id = m.id
          and (case when v_a.options is null then r.read_at is not null else r.answer is not null end)
      );
    get diagnostics v_rows = row_count;
    v_n := v_n + v_rows;
    update public.studio_announcements set penalized_at = now() where id = v_a.id;
  end loop;
  return v_n;
end $$;
revoke all on function public.studio_penalize_overdue() from public, anon, authenticated;

-- 2. Copias de seguridad: una instantánea completa cada noche, solo accesible con la clave de servicio.
create table if not exists public.studio_backups (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  tables integer not null,
  size_bytes integer not null,
  data jsonb not null
);
alter table public.studio_backups enable row level security;
revoke all on public.studio_backups from anon, authenticated;

create or replace function public.studio_backup_tables(p_for_admin boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_t text; v_rows jsonb; v_out jsonb := '{}'::jsonb;
begin
  for v_t in
    select table_name from information_schema.tables
    where table_schema = 'public' and table_type = 'BASE TABLE' and table_name like 'studio\_%'
      and table_name <> 'studio_backups'
      -- En la copia que descarga un admin no van chats con el agente, credenciales ni avisos del móvil.
      and (not p_for_admin or table_name not in ('studio_agent_messages', 'studio_agent_runs', 'studio_invitations', 'studio_capture_tokens', 'studio_push_subscriptions', 'studio_upload_tickets', 'studio_member_logins'))
    order by table_name
  loop
    if p_for_admin and v_t = 'studio_notes' then
      -- Solo notas para todos: las anónimas y las «solo yo» no salen de la app.
      select coalesce(jsonb_agg(to_jsonb(n)), '[]'::jsonb) into v_rows from public.studio_notes n where n.visibility = 'publica';
    else
      execute format('select coalesce(jsonb_agg(to_jsonb(t)), ''[]''::jsonb) from public.%I t', v_t) into v_rows;
    end if;
    v_out := v_out || jsonb_build_object(v_t, v_rows);
  end loop;
  return v_out;
end $$;
revoke all on function public.studio_backup_tables(boolean) from public, anon, authenticated;

-- Copia nocturna completa; se guardan las 14 últimas.
create or replace function public.studio_backup_snapshot() returns bigint
language plpgsql security definer set search_path = public as $$
declare v_data jsonb := public.studio_backup_tables(false); v_id bigint;
begin
  insert into public.studio_backups(tables, size_bytes, data)
    values ((select count(*) from jsonb_object_keys(v_data)), octet_length(v_data::text), v_data)
    returning id into v_id;
  delete from public.studio_backups where id not in (select id from public.studio_backups order by id desc limit 14);
  return v_id;
end $$;
revoke all on function public.studio_backup_snapshot() from public, anon, authenticated;

-- Descarga para el admin (sin lo privado de nadie).
create or replace function public.studio_backup_export() returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if public.studio_current_role() is distinct from 'admin' then raise exception 'forbidden' using errcode = 'P0001'; end if;
  return jsonb_build_object('app', 'DANZ Studio', 'exported_at', now(), 'tables', public.studio_backup_tables(true));
end $$;
revoke all on function public.studio_backup_export() from public, anon;
grant execute on function public.studio_backup_export() to authenticated;

-- Estado de las copias para el panel (solo fechas y tamaños).
create or replace function public.studio_backup_status() returns table (created_at timestamptz, tables integer, size_bytes integer)
language plpgsql stable security definer set search_path = public as $$
begin
  if public.studio_current_role() is distinct from 'admin' then raise exception 'forbidden' using errcode = 'P0001'; end if;
  return query select b.created_at, b.tables, b.size_bytes from public.studio_backups b order by b.id desc limit 14;
end $$;
revoke all on function public.studio_backup_status() from public, anon;
grant execute on function public.studio_backup_status() to authenticated;
