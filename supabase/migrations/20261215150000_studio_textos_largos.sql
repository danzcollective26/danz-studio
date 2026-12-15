-- D080: cada uno escribe lo que necesite. Se amplían los límites de los textos libres
-- (notas, ideas, hilos, comunicados, actas, material, contactos, agenda, sello, opinión).
-- Solo se amplían: no se borra ni se cambia ningún dato. Títulos y nombres siguen cortos.

alter table public.studio_notes drop constraint if exists studio_notes_body_check;
alter table public.studio_notes add constraint studio_notes_body_check check (char_length(btrim(body)) between 1 and 30000);
alter table public.studio_board_items drop constraint if exists studio_board_items_summary_check;
alter table public.studio_board_items add constraint studio_board_items_summary_check check (char_length(summary) <= 20000);
alter table public.studio_board_comments drop constraint if exists studio_board_comments_body_check;
alter table public.studio_board_comments add constraint studio_board_comments_body_check check (char_length(btrim(body)) between 1 and 20000);
alter table public.studio_announcements drop constraint if exists studio_announcements_body_check;
alter table public.studio_announcements add constraint studio_announcements_body_check check (char_length(btrim(body)) between 1 and 20000);
alter table public.studio_meetings drop constraint if exists studio_meetings_description_check;
alter table public.studio_meetings add constraint studio_meetings_description_check check (description is null or char_length(description) <= 5000);
alter table public.studio_meetings drop constraint if exists studio_meetings_summary_check;
alter table public.studio_meetings add constraint studio_meetings_summary_check check (summary is null or char_length(summary) <= 20000);
alter table public.studio_meetings drop constraint if exists studio_meetings_ai_minutes_check;
alter table public.studio_meetings add constraint studio_meetings_ai_minutes_check check (ai_minutes is null or char_length(ai_minutes) <= 30000);
alter table public.studio_meeting_points drop constraint if exists studio_meeting_points_outcome_check;
alter table public.studio_meeting_points add constraint studio_meeting_points_outcome_check check (outcome is null or char_length(outcome) <= 10000);
alter table public.studio_meeting_live drop constraint if exists studio_meeting_live_body_check;
alter table public.studio_meeting_live add constraint studio_meeting_live_body_check check (body is null or char_length(body) <= 2000);
alter table public.studio_meeting_actions drop constraint if exists studio_meeting_actions_text_check;
alter table public.studio_meeting_actions add constraint studio_meeting_actions_text_check check (char_length(btrim(text)) between 3 and 1000);
alter table public.studio_items drop constraint if exists studio_items_description_check;
alter table public.studio_items add constraint studio_items_description_check check (description is null or char_length(description) <= 5000);
alter table public.studio_loans drop constraint if exists studio_loans_reason_check;
alter table public.studio_loans add constraint studio_loans_reason_check check (char_length(btrim(reason)) between 3 and 2000);
alter table public.studio_loans drop constraint if exists studio_loans_return_note_check;
alter table public.studio_loans add constraint studio_loans_return_note_check check (return_note is null or char_length(return_note) <= 2000);
alter table public.studio_stock_moves drop constraint if exists studio_stock_moves_reason_check;
alter table public.studio_stock_moves add constraint studio_stock_moves_reason_check check (char_length(btrim(reason)) between 3 and 2000);
alter table public.studio_contacts drop constraint if exists studio_contacts_notes_check;
alter table public.studio_contacts add constraint studio_contacts_notes_check check (notes is null or char_length(notes) <= 10000);
alter table public.studio_contact_reviews drop constraint if exists studio_contact_reviews_comment_check;
alter table public.studio_contact_reviews add constraint studio_contact_reviews_comment_check check (comment is null or char_length(comment) <= 5000);
alter table public.studio_events drop constraint if exists studio_events_notes_check;
alter table public.studio_events add constraint studio_events_notes_check check (notes is null or char_length(notes) <= 10000);
alter table public.studio_releases drop constraint if exists studio_releases_notes_check;
alter table public.studio_releases add constraint studio_releases_notes_check check (notes is null or char_length(notes) <= 10000);
alter table public.studio_feedback drop constraint if exists studio_feedback_body_check;
alter table public.studio_feedback add constraint studio_feedback_body_check check (char_length(btrim(body)) between 1 and 10000);

create or replace function public.studio_meeting_add_action(p_meeting uuid, p_point uuid, p_text text, p_owner uuid, p_due date default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_meeting public.studio_meetings; v_task uuid; v_action uuid; v_text text := btrim(coalesce(p_text, ''));
begin
  if not public.studio_is_crew() then raise exception 'forbidden' using errcode = 'P0001'; end if;
  if char_length(v_text) < 3 or char_length(v_text) > 1000 then raise exception 'bad_text' using errcode = 'P0001'; end if;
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

create or replace function public.studio_propose_idea(p_title text, p_summary text, p_area text, p_anonymous boolean)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_member uuid := public.studio_current_member(); v_id uuid;
begin
  if v_member is null or not public.studio_is_crew() then raise exception 'forbidden' using errcode = 'P0001'; end if;
  if char_length(btrim(coalesce(p_title, ''))) not between 3 and 120 then raise exception 'bad_title' using errcode = 'P0001'; end if;
  -- Freno a avalanchas: como mucho 10 ideas por persona al día.
  if (select count(*) from public.studio_board_items where author_id = v_member and created_at > now() - interval '1 day') >= 10 then
    raise exception 'too_many' using errcode = 'P0001';
  end if;
  insert into public.studio_board_items(title, summary, area, origin, author_id, note_count)
  values (btrim(p_title), left(btrim(coalesce(p_summary, '')), 20000), nullif(left(btrim(coalesce(p_area, '')), 40), ''),
          'miembro', case when p_anonymous then null else v_member end, 1)
  returning id into v_id;
  return v_id;
end $$;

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
    values (v_title, nullif(left(btrim(coalesce(p_description, '')), 5000), ''),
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
