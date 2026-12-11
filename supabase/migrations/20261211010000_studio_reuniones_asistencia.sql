-- Confirmar asistencia (D070): cuando una reunión tiene fecha, cada miembro confirma si va
-- al estudio, se conecta desde casa o no puede. Se puede cambiar hasta que empieza.

create table if not exists public.studio_meeting_rsvps (
  meeting_id uuid not null references public.studio_meetings(id) on delete cascade,
  member_id uuid not null references public.studio_members(id) on delete cascade,
  answer text not null check (answer in ('estudio', 'casa', 'no')),
  updated_at timestamptz not null default now(),
  primary key (meeting_id, member_id)
);

create or replace function public.studio_meeting_rsvp(p_meeting uuid, p_answer text) returns void
language plpgsql security definer set search_path = public as $$
declare v_mode text;
begin
  if not public.studio_is_crew() then raise exception 'forbidden' using errcode = 'P0001'; end if;
  if p_answer not in ('estudio', 'casa', 'no') then raise exception 'bad_answer' using errcode = 'P0001'; end if;
  select mode into v_mode from public.studio_meetings where id = p_meeting and status = 'preparada';
  if v_mode is null then raise exception 'not_ready' using errcode = 'P0001'; end if;
  if v_mode = 'online' and p_answer = 'estudio' then raise exception 'bad_answer' using errcode = 'P0001'; end if;
  insert into public.studio_meeting_rsvps(meeting_id, member_id, answer)
    values (p_meeting, public.studio_current_member(), p_answer)
    on conflict (meeting_id, member_id) do update set answer = excluded.answer, updated_at = now();
end $$;

alter table public.studio_meeting_rsvps enable row level security;
revoke all on public.studio_meeting_rsvps from anon, authenticated;
grant select on public.studio_meeting_rsvps to authenticated;
create policy studio_rsvps_read on public.studio_meeting_rsvps for select to authenticated using (public.studio_is_crew());

revoke all on function public.studio_meeting_rsvp(uuid, text) from public, anon;
grant execute on function public.studio_meeting_rsvp(uuid, text) to authenticated;

-- Qué avisa a cada uno (D070): cada miembro elige sus avisos; solo él los ve y los cambia.
-- La votación de fecha y la fecha fijada de una reunión llegan siempre (no se guardan aquí).
create table if not exists public.studio_notify_prefs (
  member_id uuid primary key references public.studio_members(id) on delete cascade,
  prefs jsonb not null default '{}'::jsonb check (jsonb_typeof(prefs) = 'object' and pg_column_size(prefs) < 2000),
  updated_at timestamptz not null default now()
);
alter table public.studio_notify_prefs enable row level security;
revoke all on public.studio_notify_prefs from anon, authenticated;
grant select, insert (member_id, prefs, updated_at), update (prefs, updated_at) on public.studio_notify_prefs to authenticated;
create policy studio_notify_prefs_own_read on public.studio_notify_prefs for select to authenticated using (member_id = public.studio_current_member());
create policy studio_notify_prefs_own_insert on public.studio_notify_prefs for insert to authenticated with check (member_id = public.studio_current_member());
create policy studio_notify_prefs_own_update on public.studio_notify_prefs for update to authenticated
  using (member_id = public.studio_current_member()) with check (member_id = public.studio_current_member());
