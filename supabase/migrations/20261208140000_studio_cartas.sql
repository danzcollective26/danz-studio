-- DANZ Studio · cartas de bienvenida personalizadas y tareas guiadas.
-- El contenido de cada carta se escribe fuera de Git (datos personales).

create table if not exists public.studio_welcome_letters (
  member_id uuid primary key references public.studio_members(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  body text not null check (char_length(body) between 1 and 4000),
  signature text not null default 'El colectivo DANZ' check (char_length(signature) <= 120),
  photo_path text check (photo_path is null or char_length(photo_path) <= 300),
  seen_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.studio_tasks (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.studio_members(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  intro text not null default '' check (char_length(intro) <= 1200),
  steps jsonb not null default '[]'::jsonb check (jsonb_typeof(steps) = 'array' and octet_length(steps::text) < 20000),
  done_steps jsonb not null default '[]'::jsonb check (jsonb_typeof(done_steps) = 'array' and octet_length(done_steps::text) < 500),
  sort integer not null default 0,
  completed_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists studio_tasks_member_idx on public.studio_tasks(member_id, sort);

alter table public.studio_welcome_letters enable row level security;
alter table public.studio_tasks enable row level security;
revoke all on public.studio_welcome_letters, public.studio_tasks from anon, authenticated;

grant select on public.studio_welcome_letters to authenticated;
grant update (seen_at) on public.studio_welcome_letters to authenticated;
grant select on public.studio_tasks to authenticated;
grant update (done_steps, completed_at) on public.studio_tasks to authenticated;

-- Cada uno ve su carta y sus tareas; el administrador ve si se han leído y completado.
create policy studio_letters_read on public.studio_welcome_letters for select to authenticated
  using (member_id = public.studio_current_member() or public.studio_current_role() = 'admin');
create policy studio_letters_seen on public.studio_welcome_letters for update to authenticated
  using (member_id = public.studio_current_member()) with check (member_id = public.studio_current_member());
create policy studio_tasks_read on public.studio_tasks for select to authenticated
  using (member_id = public.studio_current_member() or public.studio_current_role() = 'admin');
create policy studio_tasks_progress on public.studio_tasks for update to authenticated
  using (member_id = public.studio_current_member()) with check (member_id = public.studio_current_member());
