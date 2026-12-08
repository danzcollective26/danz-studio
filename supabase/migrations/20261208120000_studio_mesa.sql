-- DANZ Studio · mesa (F1): pizarra de ideas y registro de revisiones del agente.
-- El agente de mesa escribe desde una Edge Function con la clave del servidor;
-- los miembros solo leen la pizarra y mueven tarjetas de columna.

create table if not exists public.studio_board_items (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 1 and 120),
  summary text not null default '' check (char_length(summary) <= 1200),
  area text check (area is null or char_length(area) <= 40),
  board_column text not null default 'nuevas' check (board_column in ('nuevas', 'debate', 'aceptadas', 'aparcadas')),
  note_count integer not null default 0 check (note_count >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists studio_board_items_column_idx on public.studio_board_items(board_column, updated_at desc);

create table if not exists public.studio_agent_runs (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('mesa')),
  status text not null default 'running' check (status in ('running', 'ok', 'error')),
  model text,
  notes_read integer not null default 0,
  input_tokens integer not null default 0,
  output_tokens integer not null default 0,
  error text check (error is null or char_length(error) <= 500),
  started_at timestamptz not null default now(),
  finished_at timestamptz
);

alter table public.studio_board_items enable row level security;
alter table public.studio_agent_runs enable row level security;
revoke all on public.studio_board_items, public.studio_agent_runs from anon, authenticated;

grant select on public.studio_board_items to authenticated;
grant update (board_column, updated_at) on public.studio_board_items to authenticated;
grant select on public.studio_agent_runs to authenticated;

-- Miembros y administradores ven la pizarra y mueven tarjetas; los VIP no.
create policy studio_board_read on public.studio_board_items for select to authenticated
  using (public.studio_current_role() in ('admin', 'member'));
create policy studio_board_move on public.studio_board_items for update to authenticated
  using (public.studio_current_role() in ('admin', 'member'))
  with check (public.studio_current_role() in ('admin', 'member'));

-- Solo los administradores ven el registro de revisiones (coste y uso).
create policy studio_agent_runs_admin_read on public.studio_agent_runs for select to authenticated
  using (public.studio_current_role() = 'admin');
