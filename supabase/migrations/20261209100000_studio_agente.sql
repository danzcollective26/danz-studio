-- Agente personal (D027, D049, D055): conversaciones privadas de cada miembro con su agente.
-- Solo el propio miembro las lee y las borra; ni los administradores. Se escriben únicamente
-- desde la Edge Function `agente` (clave de servicio), que también aplica el límite diario.
create table if not exists public.studio_agent_messages (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.studio_members(id) on delete cascade,
  role text not null check (role in ('user', 'assistant')),
  content text not null check (char_length(content) between 1 and 8000),
  input_tokens integer not null default 0,
  output_tokens integer not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists studio_agent_messages_member_idx on public.studio_agent_messages(member_id, created_at desc);

alter table public.studio_agent_messages enable row level security;
revoke all on public.studio_agent_messages from anon, authenticated;
grant select, delete on public.studio_agent_messages to authenticated;

create policy studio_agent_messages_own_read on public.studio_agent_messages for select to authenticated
  using (member_id = public.studio_current_member());
create policy studio_agent_messages_own_delete on public.studio_agent_messages for delete to authenticated
  using (member_id = public.studio_current_member());
