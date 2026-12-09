-- Comunicados (D059): notas generales para todo el colectivo con acuse de lectura.
-- Cualquier miembro puede enviar uno. Por persona: enviado (sin fila), abierto y leído
-- («Entendido»). Todos ven quién lo ha leído; nadie puede marcarlo por otro.

create table if not exists public.studio_announcements (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.studio_members(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  body text not null check (char_length(btrim(body)) between 1 and 4000),
  important boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists studio_announcements_created_idx on public.studio_announcements(created_at desc);

create table if not exists public.studio_announcement_reads (
  announcement_id uuid not null references public.studio_announcements(id) on delete cascade,
  member_id uuid not null references public.studio_members(id) on delete cascade,
  opened_at timestamptz not null default now(),
  read_at timestamptz,
  primary key (announcement_id, member_id)
);

-- Abrir marca «abierto»; «Entendido» marca «leído». Solo para uno mismo.
create or replace function public.studio_announcement_mark(p_announcement uuid, p_read boolean default false) returns void
language plpgsql security definer set search_path = public as $$
declare v_member uuid := public.studio_current_member();
begin
  if v_member is null or not public.studio_is_crew() then raise exception 'forbidden' using errcode = 'P0001'; end if;
  if not exists (select 1 from public.studio_announcements where id = p_announcement) then
    raise exception 'not_found' using errcode = 'P0001';
  end if;
  insert into public.studio_announcement_reads(announcement_id, member_id, read_at)
    values (p_announcement, v_member, case when p_read then now() end)
    on conflict (announcement_id, member_id) do update
      set read_at = coalesce(studio_announcement_reads.read_at, case when p_read then now() end);
end $$;

alter table public.studio_announcements enable row level security;
alter table public.studio_announcement_reads enable row level security;
revoke all on public.studio_announcements, public.studio_announcement_reads from anon, authenticated;
grant select on public.studio_announcements, public.studio_announcement_reads to authenticated;
grant insert (title, body, important, author_id) on public.studio_announcements to authenticated;
grant delete on public.studio_announcements to authenticated;

create policy studio_announcements_read on public.studio_announcements for select to authenticated using (public.studio_is_crew());
create policy studio_announcements_insert on public.studio_announcements for insert to authenticated
  with check (public.studio_is_crew() and author_id = public.studio_current_member());
-- Borrar: su autor (por si se equivocó) o un admin.
create policy studio_announcements_delete on public.studio_announcements for delete to authenticated
  using (author_id = public.studio_current_member() or public.studio_current_role() = 'admin');
create policy studio_announcement_reads_read on public.studio_announcement_reads for select to authenticated using (public.studio_is_crew());

revoke all on function public.studio_announcement_mark(uuid, boolean) from public, anon;
grant execute on function public.studio_announcement_mark(uuid, boolean) to authenticated;
