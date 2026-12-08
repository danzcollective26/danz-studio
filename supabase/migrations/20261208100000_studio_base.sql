-- DANZ Studio · base (F0): miembros, formas de entrar, invitaciones,
-- personalización del agente y notas. Proyecto Supabase propio, separado del
-- de DANZ Collective App. No contiene datos reales: los miembros se crean
-- fuera de Git (ver supabase/seed.example.sql y docs/PUESTA_EN_MARCHA.md).

-- Miembros del colectivo (D011, D018) e invitados VIP (D030).
create table if not exists public.studio_members (
  id uuid primary key default gen_random_uuid(),
  display_name text not null check (char_length(btrim(display_name)) between 1 and 40),
  role text not null default 'member' check (role in ('admin', 'member', 'vip')),
  areas text[] not null default '{}',
  active boolean not null default true,
  created_at timestamptz not null default now()
);

-- Formas de entrar (D012): cada usuario de Auth pertenece a un miembro; máximo 2 por miembro.
create table if not exists public.studio_member_logins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  member_id uuid not null references public.studio_members(id) on delete cascade,
  created_at timestamptz not null default now()
);
create index if not exists studio_member_logins_member_idx on public.studio_member_logins(member_id);

create or replace function public.studio_limit_logins() returns trigger
language plpgsql set search_path = public as $$
begin
  perform pg_advisory_xact_lock(hashtext(new.member_id::text));
  if (select count(*) from public.studio_member_logins where member_id = new.member_id) >= 2 then
    raise exception 'max_logins' using errcode = 'P0001';
  end if;
  return new;
end $$;
drop trigger if exists studio_limit_logins on public.studio_member_logins;
create trigger studio_limit_logins before insert on public.studio_member_logins
  for each row execute function public.studio_limit_logins();

-- Invitaciones de un solo uso. Solo se guarda el hash del código.
create table if not exists public.studio_invitations (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.studio_members(id) on delete cascade,
  code_hash text not null unique,
  expires_at timestamptz not null default now() + interval '14 days',
  used_at timestamptz,
  created_at timestamptz not null default now()
);

-- Personalización del agente personal (D027).
create table if not exists public.studio_agent_settings (
  member_id uuid primary key references public.studio_members(id) on delete cascade,
  settings jsonb not null default '{}'::jsonb check (octet_length(settings::text) < 4000),
  updated_at timestamptz not null default now()
);

-- Notas (D009, D026, D035). «privada»: solo el autor y el agente de mesa en el
-- servidor; «solo_yo»: solo el autor. El agente de mesa nunca lee desde el navegador.
create table if not exists public.studio_notes (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.studio_members(id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 5000),
  visibility text not null default 'publica' check (visibility in ('publica', 'privada', 'solo_yo')),
  area text check (area is null or char_length(area) <= 40),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists studio_notes_member_created_idx on public.studio_notes(member_id, created_at desc);
create index if not exists studio_notes_public_created_idx on public.studio_notes(created_at desc) where visibility = 'publica';

-- Funciones de identidad (security definer para evitar recursión de RLS).
create or replace function public.studio_current_member() returns uuid
language sql stable security definer set search_path = public as $$
  select l.member_id from public.studio_member_logins l
  join public.studio_members m on m.id = l.member_id
  where l.user_id = auth.uid() and m.active
$$;

create or replace function public.studio_current_role() returns text
language sql stable security definer set search_path = public as $$
  select m.role from public.studio_member_logins l
  join public.studio_members m on m.id = l.member_id
  where l.user_id = auth.uid() and m.active
$$;

create or replace function public.studio_hash_code(p_code text) returns text
language sql immutable set search_path = public as $$
  select encode(sha256(convert_to(upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g')), 'UTF8')), 'hex')
$$;

-- Canjear una invitación: vincula la cuenta actual al miembro invitado.
create or replace function public.studio_claim_invitation(p_code text) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_inv public.studio_invitations;
begin
  if auth.uid() is null then raise exception 'not_authenticated' using errcode = 'P0001'; end if;
  if exists (select 1 from public.studio_member_logins where user_id = auth.uid()) then
    raise exception 'already_linked' using errcode = 'P0001';
  end if;
  select * into v_inv from public.studio_invitations
    where code_hash = public.studio_hash_code(p_code) and used_at is null and expires_at > now()
    for update;
  if not found then raise exception 'invalid_invitation' using errcode = 'P0001'; end if;
  insert into public.studio_member_logins(user_id, member_id) values (auth.uid(), v_inv.member_id);
  update public.studio_invitations set used_at = now() where id = v_inv.id;
  return v_inv.member_id;
end $$;

-- Crear una invitación (solo administradores). Devuelve el código una única vez.
create or replace function public.studio_create_invitation(p_member uuid) returns text
language plpgsql security definer set search_path = public as $$
declare v_code text;
begin
  if public.studio_current_role() is distinct from 'admin' then
    raise exception 'forbidden' using errcode = 'P0001';
  end if;
  v_code := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12));
  insert into public.studio_invitations(member_id, code_hash) values (p_member, public.studio_hash_code(v_code));
  return v_code;
end $$;

-- Permisos.
alter table public.studio_members enable row level security;
alter table public.studio_member_logins enable row level security;
alter table public.studio_invitations enable row level security;
alter table public.studio_agent_settings enable row level security;
alter table public.studio_notes enable row level security;

revoke all on public.studio_members, public.studio_member_logins, public.studio_invitations,
  public.studio_agent_settings, public.studio_notes from anon, authenticated;
revoke all on function public.studio_claim_invitation(text), public.studio_create_invitation(uuid),
  public.studio_current_member(), public.studio_current_role() from public, anon;
grant execute on function public.studio_claim_invitation(text), public.studio_create_invitation(uuid),
  public.studio_current_member(), public.studio_current_role() to authenticated;

grant select on public.studio_members to authenticated;
grant update (display_name, areas, role, active) on public.studio_members to authenticated;
grant select on public.studio_member_logins to authenticated;
grant select, insert, update on public.studio_agent_settings to authenticated;
grant select, insert, update, delete on public.studio_notes to authenticated;

-- Miembros: cada uno se ve a sí mismo; miembros y admins ven al colectivo; los VIP no.
create policy studio_members_read on public.studio_members for select to authenticated using (
  id = public.studio_current_member() or public.studio_current_role() in ('admin', 'member')
);
create policy studio_members_admin_update on public.studio_members for update to authenticated
  using (public.studio_current_role() = 'admin') with check (public.studio_current_role() = 'admin');

create policy studio_logins_read on public.studio_member_logins for select to authenticated using (
  user_id = auth.uid() or public.studio_current_role() = 'admin'
);

create policy studio_agent_settings_own on public.studio_agent_settings for all to authenticated
  using (member_id = public.studio_current_member())
  with check (member_id = public.studio_current_member());

create policy studio_notes_insert on public.studio_notes for insert to authenticated with check (
  member_id = public.studio_current_member() and public.studio_current_role() in ('admin', 'member')
);
create policy studio_notes_read on public.studio_notes for select to authenticated using (
  member_id = public.studio_current_member()
  or (visibility = 'publica' and public.studio_current_role() in ('admin', 'member'))
);
create policy studio_notes_update_own on public.studio_notes for update to authenticated
  using (member_id = public.studio_current_member()) with check (member_id = public.studio_current_member());
create policy studio_notes_delete_own on public.studio_notes for delete to authenticated
  using (member_id = public.studio_current_member());
