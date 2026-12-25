-- Alta rápida de material (D087): foto pequeña de cada cosa, reducida en el móvil antes de subirla.
alter table public.studio_items add column if not exists photo_data text
  constraint studio_items_photo_check check (photo_data is null or (photo_data ~ '^data:image/(jpeg|png|webp);base64,' and char_length(photo_data) <= 60000));
-- La lista pregunta solo si hay foto; las fotos se piden aparte.
alter table public.studio_items add column if not exists has_photo boolean generated always as (photo_data is not null) stored;
grant insert (photo_data), update (photo_data) on public.studio_items to authenticated;

-- Ideas con fecha para decidir (D088): cualquiera del colectivo la pone, la cambia o la quita.
alter table public.studio_board_items add column if not exists decide_by date;
grant update (decide_by) on public.studio_board_items to authenticated;

-- Al aceptar una idea sale una tarea del colectivo, una sola por idea.
alter table public.studio_shared_tasks add column if not exists board_item_id uuid references public.studio_board_items(id) on delete set null;
create unique index if not exists studio_shared_tasks_board_item_idx on public.studio_shared_tasks(board_item_id) where board_item_id is not null;
alter table public.studio_shared_tasks drop constraint if exists studio_shared_tasks_source_check;
alter table public.studio_shared_tasks add constraint studio_shared_tasks_source_check check (source in ('persona', 'acuerdo', 'acta', 'idea'));

create or replace function public.studio_accept_idea(p_item uuid, p_title text, p_owner uuid default null, p_due date default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_task uuid; v_title text := btrim(coalesce(p_title, ''));
begin
  if not public.studio_is_crew() then raise exception 'forbidden' using errcode = 'P0001'; end if;
  if char_length(v_title) < 3 or char_length(v_title) > 1000 then raise exception 'bad_text' using errcode = 'P0001'; end if;
  if p_due is not null and (p_due < public.studio_today() or p_due > public.studio_today() + 365) then
    raise exception 'bad_due' using errcode = 'P0001';
  end if;
  -- Bloquea la idea: si dos personas la aceptan a la vez, solo sale una tarea.
  perform 1 from public.studio_board_items where id = p_item for update;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  if exists (select 1 from public.studio_shared_tasks where board_item_id = p_item) then raise exception 'already' using errcode = 'P0001'; end if;
  update public.studio_board_items set board_column = 'aceptadas', updated_at = now() where id = p_item;
  insert into public.studio_shared_tasks(title, owner_member_id, due_on, board_item_id, source, created_by)
    values (v_title, p_owner, p_due, p_item, 'idea', public.studio_current_member())
    returning id into v_task;
  return v_task;
end $$;
revoke all on function public.studio_accept_idea(uuid, text, uuid, date) from public, anon;
grant execute on function public.studio_accept_idea(uuid, text, uuid, date) to authenticated;
