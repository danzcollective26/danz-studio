-- Escuchar la reunión (D076): un móvil graba en trozos, Whisper (Groq) los pasa a texto y
-- el agente saca el acta. Solo la función `escuchar` (service role) escribe; el colectivo lee.

create table if not exists public.studio_meeting_transcripts (
  id uuid primary key default gen_random_uuid(),
  meeting_id uuid not null references public.studio_meetings(id) on delete cascade,
  member_id uuid references public.studio_members(id) on delete set null,
  seq bigint not null,
  body text not null check (char_length(body) between 1 and 20000),
  created_at timestamptz not null default now(),
  unique (meeting_id, member_id, seq)
);
create index if not exists studio_meeting_transcripts_meeting_idx on public.studio_meeting_transcripts(meeting_id, created_at);

alter table public.studio_meetings
  add column if not exists ai_minutes text check (ai_minutes is null or char_length(ai_minutes) <= 12000),
  add column if not exists ai_minutes_at timestamptz;

alter table public.studio_meeting_transcripts enable row level security;
revoke all on public.studio_meeting_transcripts from anon, authenticated;
grant select on public.studio_meeting_transcripts to authenticated;
drop policy if exists studio_meeting_transcripts_read on public.studio_meeting_transcripts;
create policy studio_meeting_transcripts_read on public.studio_meeting_transcripts for select to authenticated
  using (public.studio_is_crew());
