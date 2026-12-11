-- Citados (D071): quien convoca cita a todo el colectivo o elige a quién. Los avisos, los
-- recordatorios y la lista de «faltan» van solo a los citados; la reunión la ve todo el colectivo.
alter table public.studio_meetings add column if not exists invitees uuid[]
  check (invitees is null or (cardinality(invitees) between 1 and 40));

-- Limpia la lista: solo miembros activos del colectivo, sin repetidos y siempre con quien convoca.
create or replace function public.studio_meeting_clean_invitees(p_invitees uuid[], p_owner uuid) returns uuid[]
language sql stable security definer set search_path = public as $$
  select case when p_invitees is null then null else (
    select array_agg(distinct m.id order by m.id) from public.studio_members m
    where m.active and m.role in ('admin', 'member') and (m.id = any(p_invitees) or m.id = p_owner)
  ) end
$$;
revoke all on function public.studio_meeting_clean_invitees(uuid[], uuid) from public, anon, authenticated;

drop function if exists public.studio_meeting_propose(text, text, text, text, timestamptz[]);
create or replace function public.studio_meeting_propose(p_title text, p_description text, p_place text, p_mode text, p_options timestamptz[], p_invitees uuid[] default null)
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
  insert into public.studio_meetings(title, description, place, mode, scheduled_at, status, room, created_by, fixed_at, invitees)
    values (v_title, nullif(left(btrim(coalesce(p_description, '')), 600), ''),
      case when p_mode = 'online' then null else nullif(left(btrim(coalesce(p_place, '')), 80), '') end,
      coalesce(p_mode, 'mixta'), v_opts[1],
      case when array_length(v_opts, 1) = 1 then 'preparada' else 'propuesta' end,
      'danz-reunion-' || substr(md5(gen_random_uuid()::text), 1, 12), v_me,
      case when array_length(v_opts, 1) = 1 then now() end,
      public.studio_meeting_clean_invitees(p_invitees, v_me))
    returning id into v_id;
  insert into public.studio_meeting_options(meeting_id, starts_at) select v_id, o from unnest(v_opts) o;
  insert into public.studio_meeting_votes(option_id, meeting_id, member_id, answer)
    select id, v_id, v_me, 'si' from public.studio_meeting_options where meeting_id = v_id;
  return v_id;
end $$;

-- Cambiar a quién se cita (null = a todos): quien convoca o un admin, antes de empezar.
create or replace function public.studio_meeting_set_invitees(p_meeting uuid, p_invitees uuid[]) returns void
language plpgsql security definer set search_path = public as $$
declare v_m public.studio_meetings;
begin
  if not public.studio_is_crew() then raise exception 'forbidden' using errcode = 'P0001'; end if;
  select * into v_m from public.studio_meetings where id = p_meeting for update;
  if not found or v_m.status not in ('propuesta', 'preparada') then raise exception 'not_ready' using errcode = 'P0001'; end if;
  if v_m.created_by is distinct from public.studio_current_member() and public.studio_current_role() <> 'admin' then
    raise exception 'forbidden' using errcode = 'P0001';
  end if;
  update public.studio_meetings set invitees = public.studio_meeting_clean_invitees(p_invitees, v_m.created_by) where id = p_meeting;
end $$;

revoke all on function public.studio_meeting_propose(text, text, text, text, timestamptz[], uuid[]), public.studio_meeting_set_invitees(uuid, uuid[]) from public, anon;
grant execute on function public.studio_meeting_propose(text, text, text, text, timestamptz[], uuid[]), public.studio_meeting_set_invitees(uuid, uuid[]) to authenticated;
