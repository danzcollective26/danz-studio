-- Red de contactos con valoraciones (D060): gente y sitios con los que trabaja el colectivo.
-- Solo el colectivo (no los VIP) los ve. Cada miembro deja una valoración por contacto.

create table if not exists public.studio_contacts (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 80),
  kind text not null default 'otro'
    check (kind in ('foto_video', 'sala', 'promotor', 'proveedor', 'taller', 'artista', 'prensa', 'marca', 'otro')),
  company text check (company is null or char_length(company) <= 80),
  city text check (city is null or char_length(city) <= 60),
  phone text check (phone is null or phone ~ '^[0-9 +()-]{6,25}$'),
  email text check (email is null or (char_length(email) <= 120 and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$')),
  instagram text check (instagram is null or instagram ~ '^[A-Za-z0-9._]{1,40}$'),
  website text check (website is null or (website like 'https://%' and char_length(website) <= 200)),
  notes text check (notes is null or char_length(notes) <= 1000),
  known_by uuid references public.studio_members(id) on delete set null,
  created_by uuid references public.studio_members(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists studio_contacts_kind_idx on public.studio_contacts(kind, name);

create table if not exists public.studio_contact_reviews (
  contact_id uuid not null references public.studio_contacts(id) on delete cascade,
  member_id uuid not null references public.studio_members(id) on delete cascade,
  stars integer not null check (stars between 1 and 5),
  comment text check (comment is null or char_length(comment) <= 500),
  updated_at timestamptz not null default now(),
  primary key (contact_id, member_id)
);

alter table public.studio_contacts enable row level security;
alter table public.studio_contact_reviews enable row level security;
revoke all on public.studio_contacts, public.studio_contact_reviews from anon, authenticated;

grant select on public.studio_contacts, public.studio_contact_reviews to authenticated;
grant insert (id, name, kind, company, city, phone, email, instagram, website, notes, known_by, created_by) on public.studio_contacts to authenticated;
grant update (name, kind, company, city, phone, email, instagram, website, notes, known_by, updated_at) on public.studio_contacts to authenticated;
grant delete on public.studio_contacts to authenticated;
grant insert (contact_id, member_id, stars, comment), update (stars, comment, updated_at), delete on public.studio_contact_reviews to authenticated;

create policy studio_contacts_read on public.studio_contacts for select to authenticated using (public.studio_is_crew());
create policy studio_contacts_insert on public.studio_contacts for insert to authenticated
  with check (public.studio_is_crew() and created_by = public.studio_current_member());
-- Cualquiera del colectivo puede completar los datos (cambia un teléfono, añade la web…).
create policy studio_contacts_update on public.studio_contacts for update to authenticated
  using (public.studio_is_crew()) with check (public.studio_is_crew());
-- Borrar: quien lo añadió o un admin.
create policy studio_contacts_delete on public.studio_contacts for delete to authenticated
  using (created_by = public.studio_current_member() or public.studio_current_role() = 'admin');

create policy studio_reviews_read on public.studio_contact_reviews for select to authenticated using (public.studio_is_crew());
create policy studio_reviews_insert on public.studio_contact_reviews for insert to authenticated
  with check (public.studio_is_crew() and member_id = public.studio_current_member());
create policy studio_reviews_update on public.studio_contact_reviews for update to authenticated
  using (member_id = public.studio_current_member()) with check (member_id = public.studio_current_member());
create policy studio_reviews_delete on public.studio_contact_reviews for delete to authenticated
  using (member_id = public.studio_current_member());
