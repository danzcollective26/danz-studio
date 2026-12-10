-- Mesa que se gestiona sola (D069): el agente de mesa relaciona ideas entre sí (parecida,
-- se complementan, una depende de otra) y une las que son casi la misma: la repetida pasa a
-- «Luego» con una nota y su hilo se mueve a la que queda. Solo escribe la clave de servicio.

alter table public.studio_board_items add column if not exists linked_at timestamptz;

create table if not exists public.studio_board_links (
  a_id uuid not null references public.studio_board_items(id) on delete cascade,
  b_id uuid not null references public.studio_board_items(id) on delete cascade,
  kind text not null check (kind in ('parecida', 'complementa', 'depende')),
  reason text check (reason is null or char_length(reason) <= 200),
  created_at timestamptz not null default now(),
  primary key (a_id, b_id),
  check (a_id < b_id)
);
create index if not exists studio_board_links_b_idx on public.studio_board_links(b_id);

alter table public.studio_board_links enable row level security;
revoke all on public.studio_board_links from anon, authenticated;
grant select on public.studio_board_links to authenticated;
create policy studio_board_links_read on public.studio_board_links for select to authenticated using (public.studio_is_crew());
