-- Asistencia por voto (D075): quien votó «me viene bien» a la fecha que se fija queda confirmado
-- solo (en el estudio, o desde casa si la reunión es online). Luego puede cambiarlo.
alter table public.studio_meeting_rsvps add column if not exists auto boolean not null default false;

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
  -- Quien dijo «me viene bien» a esta fecha, confirmado de primeras.
  insert into public.studio_meeting_rsvps(meeting_id, member_id, answer, auto)
    select p_meeting, v.member_id, case when v_m.mode = 'online' then 'casa' else 'estudio' end, true
    from public.studio_meeting_votes v where v.option_id = p_option and v.answer = 'si'
  on conflict (meeting_id, member_id) do nothing;
end $$;

-- Cuando alguien elige él mismo, deja de ser automático.
create or replace function public.studio_meeting_rsvp(p_meeting uuid, p_answer text) returns void
language plpgsql security definer set search_path = public as $$
declare v_mode text;
begin
  if not public.studio_is_crew() then raise exception 'forbidden' using errcode = 'P0001'; end if;
  if p_answer not in ('estudio', 'casa', 'no') then raise exception 'bad_answer' using errcode = 'P0001'; end if;
  select mode into v_mode from public.studio_meetings where id = p_meeting and status = 'preparada';
  if v_mode is null then raise exception 'not_ready' using errcode = 'P0001'; end if;
  if v_mode = 'online' and p_answer = 'estudio' then raise exception 'bad_answer' using errcode = 'P0001'; end if;
  insert into public.studio_meeting_rsvps(meeting_id, member_id, answer, auto)
    values (p_meeting, public.studio_current_member(), p_answer, false)
    on conflict (meeting_id, member_id) do update set answer = excluded.answer, auto = false, updated_at = now();
end $$;

-- Las reuniones ya fijadas: se aplica lo mismo a quien votó «me viene bien» y aún no había confirmado.
insert into public.studio_meeting_rsvps(meeting_id, member_id, answer, auto)
  select m.id, v.member_id, case when m.mode = 'online' then 'casa' else 'estudio' end, true
  from public.studio_meetings m
  join public.studio_meeting_options o on o.meeting_id = m.id and o.starts_at = m.scheduled_at
  join public.studio_meeting_votes v on v.option_id = o.id and v.answer = 'si'
  where m.status = 'preparada'
on conflict (meeting_id, member_id) do nothing;
