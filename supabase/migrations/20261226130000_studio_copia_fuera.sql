-- Copia semanal fuera de Supabase (D093). Aquí solo se guarda la llave PÚBLICA (sirve para cerrar la copia,
-- no para abrirla), qué repositorio privado puede pedirla y cuándo fue la última. No se borra nada.
create table if not exists public.studio_offsite_backup (
  id boolean primary key default true check (id),
  public_key jsonb,
  key_set_at timestamptz,
  key_set_by uuid references public.studio_members(id) on delete set null,
  repository_id text check (repository_id is null or repository_id ~ '^[0-9]{1,20}$'),
  last_at timestamptz,
  last_files integer,
  last_bytes bigint
);
insert into public.studio_offsite_backup(id) values (true) on conflict do nothing;
alter table public.studio_offsite_backup enable row level security;
revoke all on public.studio_offsite_backup from public, anon, authenticated;

create or replace function public.studio_offsite_status()
returns table (has_key boolean, key_set_at timestamptz, connected boolean, last_at timestamptz, last_files integer, last_bytes bigint)
language plpgsql stable security definer set search_path = public as $$
begin
  if public.studio_current_role() is distinct from 'admin' then raise exception 'forbidden' using errcode = 'P0001'; end if;
  return query select b.public_key is not null, b.key_set_at, b.repository_id is not null, b.last_at, b.last_files, b.last_bytes
    from public.studio_offsite_backup b;
end $$;

-- La llave la crea el móvil del administrador; la privada nunca llega aquí (y si llegara, se rechaza).
create or replace function public.studio_offsite_set_key(p_key jsonb) returns void
language plpgsql security definer set search_path = public as $$
begin
  if public.studio_current_role() is distinct from 'admin' then raise exception 'forbidden' using errcode = 'P0001'; end if;
  if p_key is null or jsonb_typeof(p_key) <> 'object' or p_key ?| array['d', 'p', 'q', 'dp', 'dq', 'qi']
     or p_key->>'kty' is distinct from 'RSA' or p_key->>'e' is distinct from 'AQAB'
     or coalesce(p_key->>'n', '') !~ '^[A-Za-z0-9_-]+$' or char_length(p_key->>'n') not between 680 and 690 then
    raise exception 'bad_key' using errcode = 'P0001';
  end if;
  update public.studio_offsite_backup
    set public_key = jsonb_build_object('kty', 'RSA', 'e', p_key->>'e', 'n', p_key->>'n'), key_set_at = now(), key_set_by = public.studio_current_member();
end $$;

-- Lo mismo que puede descargar un administrador: sin chats con el agente ni notas anónimas o «solo yo».
create or replace function public.studio_offsite_data() returns jsonb
language sql security definer set search_path = public as $$
  select jsonb_build_object('app', 'DANZ Studio', 'exported_at', now(), 'tables', public.studio_backup_tables(true))
$$;

revoke all on function public.studio_offsite_status(), public.studio_offsite_set_key(jsonb), public.studio_offsite_data() from public, anon, authenticated;
grant execute on function public.studio_offsite_status(), public.studio_offsite_set_key(jsonb) to authenticated;
