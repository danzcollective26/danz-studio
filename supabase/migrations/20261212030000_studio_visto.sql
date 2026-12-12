-- Visto (D074): al abrir la app, lo pendiente de responder sale delante (votar fecha, confirmar
-- asistencia, comunicados importantes) y queda registrado que cada uno lo ha visto: cuántas veces
-- y cuándo. Lo ve todo el colectivo, como las listas de «faltan».
create table if not exists public.studio_seen (
  member_id uuid not null references public.studio_members(id) on delete cascade,
  kind text not null check (kind in ('reunion_votar', 'reunion_confirmar', 'comunicado')),
  ref_id uuid not null,
  first_at timestamptz not null default now(),
  last_at timestamptz not null default now(),
  times integer not null default 1 check (times between 1 and 100000),
  primary key (member_id, kind, ref_id)
);
create index if not exists studio_seen_ref_idx on public.studio_seen(ref_id);

-- Apunta que el miembro actual ha visto estas cosas (como mucho una vez por minuto cuenta).
create or replace function public.studio_mark_seen(p_kind text, p_refs uuid[]) returns void
language plpgsql security definer set search_path = public as $$
declare v_me uuid := public.studio_current_member();
begin
  if not public.studio_is_crew() then raise exception 'forbidden' using errcode = 'P0001'; end if;
  if p_kind not in ('reunion_votar', 'reunion_confirmar', 'comunicado') then raise exception 'bad_kind' using errcode = 'P0001'; end if;
  if p_refs is null or cardinality(p_refs) = 0 then return; end if;
  if cardinality(p_refs) > 50 then raise exception 'too_many' using errcode = 'P0001'; end if;
  insert into public.studio_seen(member_id, kind, ref_id)
    select v_me, p_kind, r from (select distinct unnest(p_refs) as r) x
    where (p_kind like 'reunion_%' and exists (select 1 from public.studio_meetings m where m.id = x.r))
       or (p_kind = 'comunicado' and exists (select 1 from public.studio_announcements a where a.id = x.r))
  on conflict (member_id, kind, ref_id) do update
    set times = case when studio_seen.last_at < now() - interval '1 minute' then least(studio_seen.times + 1, 100000) else studio_seen.times end,
        last_at = now();
end $$;

alter table public.studio_seen enable row level security;
revoke all on public.studio_seen from anon, authenticated;
grant select on public.studio_seen to authenticated;
create policy studio_seen_read on public.studio_seen for select to authenticated using (public.studio_is_crew());
revoke all on function public.studio_mark_seen(text, uuid[]) from public, anon;
grant execute on function public.studio_mark_seen(text, uuid[]) to authenticated;
