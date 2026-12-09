-- Avisos en el móvil (D058): suscripciones Web Push de cada miembro.
-- Solo el propio miembro ve y borra las suyas. Las envía la Edge Function `avisos`
-- con la clave de servicio; la tarea diaria se programa en Supabase (ver docs/AVISOS.md).

create table if not exists public.studio_push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.studio_members(id) on delete cascade,
  endpoint text not null unique check (endpoint like 'https://%' and char_length(endpoint) <= 1000),
  p256dh text not null check (char_length(p256dh) between 20 and 200),
  auth text not null check (char_length(auth) between 8 and 100),
  user_agent text check (user_agent is null or char_length(user_agent) <= 300),
  created_at timestamptz not null default now(),
  last_sent_at timestamptz
);
create index if not exists studio_push_subscriptions_member_idx on public.studio_push_subscriptions(member_id);

-- Registrar este móvil (si el mismo navegador ya estaba, pasa a ser de quien lo usa ahora). Máximo 4 por persona.
create or replace function public.studio_push_subscribe(p_endpoint text, p_p256dh text, p_auth text, p_user_agent text default null) returns void
language plpgsql security definer set search_path = public as $$
declare v_member uuid := public.studio_current_member();
begin
  if v_member is null or public.studio_current_role() not in ('admin', 'member') then
    raise exception 'forbidden' using errcode = 'P0001';
  end if;
  delete from public.studio_push_subscriptions where endpoint = p_endpoint;
  delete from public.studio_push_subscriptions where id in (
    select id from public.studio_push_subscriptions where member_id = v_member order by created_at desc offset 3);
  insert into public.studio_push_subscriptions(member_id, endpoint, p256dh, auth, user_agent)
    values (v_member, p_endpoint, p_p256dh, p_auth, left(p_user_agent, 300));
end $$;

alter table public.studio_push_subscriptions enable row level security;
revoke all on public.studio_push_subscriptions from anon, authenticated;
grant select (id, endpoint, created_at, last_sent_at), delete on public.studio_push_subscriptions to authenticated;
create policy studio_push_own_read on public.studio_push_subscriptions for select to authenticated
  using (member_id = public.studio_current_member());
create policy studio_push_own_delete on public.studio_push_subscriptions for delete to authenticated
  using (member_id = public.studio_current_member());

revoke all on function public.studio_push_subscribe(text, text, text, text) from public, anon;
grant execute on function public.studio_push_subscribe(text, text, text, text) to authenticated;
