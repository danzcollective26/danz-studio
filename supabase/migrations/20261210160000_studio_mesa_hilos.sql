-- D066: Mesa viva. Ideas con autor (si es pública o la propone él), valoración del agente,
-- hilos de comentarios y análisis a fondo. El agente de mesa revisa solo cada hora.

alter table public.studio_board_items
  add column if not exists author_id uuid references public.studio_members(id) on delete set null,
  add column if not exists origin text not null default 'agente' check (origin in ('agente', 'miembro')),
  add column if not exists score smallint check (score is null or score between 1 and 5),
  add column if not exists verdict text check (verdict is null or char_length(verdict) <= 400),
  add column if not exists next_step text check (next_step is null or char_length(next_step) <= 240),
  add column if not exists analyzed_at timestamptz;

-- Hilo de cada idea. member_id nulo = lo escribe el agente (análisis).
create table if not exists public.studio_board_comments (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references public.studio_board_items(id) on delete cascade,
  member_id uuid references public.studio_members(id) on delete cascade,
  kind text not null default 'comentario' check (kind in ('comentario', 'analisis')),
  body text not null check (char_length(btrim(body)) between 1 and 4000),
  created_at timestamptz not null default now()
);
create index if not exists studio_board_comments_item_idx on public.studio_board_comments(item_id, created_at);
alter table public.studio_board_comments enable row level security;
revoke all on public.studio_board_comments from anon, authenticated;
grant select, delete on public.studio_board_comments to authenticated;
grant insert (id, item_id, member_id, body) on public.studio_board_comments to authenticated;
create policy studio_board_comments_read on public.studio_board_comments for select to authenticated using (public.studio_is_crew());
create policy studio_board_comments_insert on public.studio_board_comments for insert to authenticated
  with check (public.studio_is_crew() and member_id = public.studio_current_member() and kind = 'comentario' and char_length(body) <= 1500);
create policy studio_board_comments_delete on public.studio_board_comments for delete to authenticated
  using (member_id = public.studio_current_member() or public.studio_current_role() = 'admin');

-- Proponer una idea directamente a la Mesa: con tu nombre o anónima.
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
  values (btrim(p_title), left(btrim(coalesce(p_summary, '')), 1200), nullif(left(btrim(coalesce(p_area, '')), 40), ''),
          'miembro', case when p_anonymous then null else v_member end, 1)
  returning id into v_id;
  return v_id;
end $$;
revoke all on function public.studio_propose_idea(text, text, text, boolean) from public, anon;
grant execute on function public.studio_propose_idea(text, text, text, boolean) to authenticated;
