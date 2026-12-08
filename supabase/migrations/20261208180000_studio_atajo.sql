-- DANZ Studio · código personal para el Atajo de iPhone «Compartir con DANZ».
-- Solo se guarda el hash; el código se muestra una vez al crearlo.

create table if not exists public.studio_capture_tokens (
  member_id uuid primary key references public.studio_members(id) on delete cascade,
  token_hash text not null unique,
  created_at timestamptz not null default now(),
  last_used_at timestamptz
);
alter table public.studio_capture_tokens enable row level security;
revoke all on public.studio_capture_tokens from anon, authenticated;

-- Crea (o cambia) el código del miembro actual. El anterior deja de valer.
create or replace function public.studio_new_capture_token() returns text
language plpgsql security definer set search_path = public as $$
declare v_member uuid := public.studio_current_member(); v_token text;
begin
  if v_member is null or public.studio_current_role() not in ('admin', 'member') then
    raise exception 'forbidden' using errcode = 'P0001';
  end if;
  v_token := 'danz_' || replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
  insert into public.studio_capture_tokens(member_id, token_hash) values (v_member, encode(sha256(convert_to(v_token, 'UTF8')), 'hex'))
  on conflict (member_id) do update set token_hash = excluded.token_hash, created_at = now(), last_used_at = null;
  return v_token;
end $$;

create or replace function public.studio_has_capture_token() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.studio_capture_tokens where member_id = public.studio_current_member())
$$;

revoke all on function public.studio_new_capture_token(), public.studio_has_capture_token() from public, anon;
grant execute on function public.studio_new_capture_token(), public.studio_has_capture_token() to authenticated;
