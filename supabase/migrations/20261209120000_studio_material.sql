-- Material, préstamos y puntos de confianza (D019, D037, D056).
-- Todo lo que cambia un préstamo o los puntos pasa por funciones del servidor, así nadie
-- puede saltarse las reglas desde el navegador. Los miembros ven quién tiene qué y por qué.

create table if not exists public.studio_items (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 80),
  category text not null default 'otro'
    check (category in ('ropa', '3d', 'filamento', 'sonido', 'video', 'dj', 'estudio', 'otro')),
  description text check (description is null or char_length(description) <= 600),
  location text check (location is null or char_length(location) <= 80),
  owner_member_id uuid references public.studio_members(id) on delete set null, -- null = del colectivo
  status text not null default 'disponible' check (status in ('disponible', 'prestado', 'reparacion', 'baja')),
  consumable boolean not null default false,
  quantity numeric(10, 2) check (quantity is null or quantity >= 0),
  unit text check (unit is null or char_length(unit) <= 12),
  created_by uuid references public.studio_members(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (not consumable or (quantity is not null and unit is not null))
);
create index if not exists studio_items_category_idx on public.studio_items(category, name);

create table if not exists public.studio_loans (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references public.studio_items(id) on delete cascade,
  member_id uuid not null references public.studio_members(id) on delete cascade,
  reason text not null check (char_length(btrim(reason)) between 3 and 300),
  taken_at timestamptz not null default now(),
  due_on date not null,
  extensions integer not null default 0 check (extensions between 0 and 2),
  returned_at timestamptz,
  return_note text check (return_note is null or char_length(return_note) <= 300),
  returned_by uuid references public.studio_members(id) on delete set null
);
create index if not exists studio_loans_item_idx on public.studio_loans(item_id, taken_at desc);
create index if not exists studio_loans_member_idx on public.studio_loans(member_id, taken_at desc);
create unique index if not exists studio_loans_one_open_idx on public.studio_loans(item_id) where returned_at is null;

-- Gasto y reposición de consumibles (filamento, cinta, pilas…).
create table if not exists public.studio_stock_moves (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references public.studio_items(id) on delete cascade,
  member_id uuid not null references public.studio_members(id) on delete cascade,
  amount numeric(10, 2) not null check (amount <> 0),
  reason text not null check (char_length(btrim(reason)) between 3 and 300),
  created_at timestamptz not null default now()
);
create index if not exists studio_stock_moves_item_idx on public.studio_stock_moves(item_id, created_at desc);

-- Puntos de confianza: suaves, para premiar más que castigar. Se empieza con 10.
create table if not exists public.studio_trust_events (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.studio_members(id) on delete cascade,
  points integer not null check (points between -5 and 5 and points <> 0),
  kind text not null check (kind in ('a_tiempo', 'retraso', 'cuota', 'ajuste')),
  reason text not null check (char_length(btrim(reason)) between 3 and 200),
  loan_id uuid references public.studio_loans(id) on delete set null,
  created_by uuid references public.studio_members(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists studio_trust_events_member_idx on public.studio_trust_events(member_id, created_at desc);

-- Fecha de hoy en Madrid (el colectivo vive allí).
create or replace function public.studio_today() returns date
language sql stable set search_path = public as $$ select (now() at time zone 'Europe/Madrid')::date $$;

-- Puntos que da una devolución según los días de retraso.
create or replace function public.studio_return_points(p_days_late integer) returns integer
language sql immutable set search_path = public as $$
  select case
    when p_days_late <= 0 then 2
    when p_days_late <= 2 then -1
    when p_days_late <= 7 then -2
    else -3
  end
$$;

create or replace function public.studio_trust_score(p_member uuid) returns integer
language sql stable security definer set search_path = public as $$
  select 10 + coalesce(sum(points), 0)::integer from public.studio_trust_events where member_id = p_member
$$;

-- Llevarse algo: hay que decir para qué y hasta cuándo (máximo 60 días).
create or replace function public.studio_take_item(p_item uuid, p_reason text, p_due date) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_member uuid := public.studio_current_member(); v_item public.studio_items; v_loan uuid;
begin
  if v_member is null or public.studio_current_role() not in ('admin', 'member') then
    raise exception 'forbidden' using errcode = 'P0001';
  end if;
  if char_length(btrim(coalesce(p_reason, ''))) < 3 then raise exception 'reason_required' using errcode = 'P0001'; end if;
  if p_due is null or p_due < public.studio_today() or p_due > public.studio_today() + 60 then
    raise exception 'bad_due' using errcode = 'P0001';
  end if;
  select * into v_item from public.studio_items where id = p_item for update;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  if v_item.consumable then raise exception 'consumable' using errcode = 'P0001'; end if;
  if v_item.status <> 'disponible' then raise exception 'not_available' using errcode = 'P0001'; end if;
  insert into public.studio_loans(item_id, member_id, reason, due_on)
    values (p_item, v_member, btrim(p_reason), p_due) returning id into v_loan;
  update public.studio_items set status = 'prestado', updated_at = now() where id = p_item;
  return v_loan;
end $$;

-- Devolver: quien lo tiene, el dueño de la cosa o un admin. Los puntos van a quien lo tenía.
create or replace function public.studio_return_item(p_loan uuid, p_note text default null) returns integer
language plpgsql security definer set search_path = public as $$
declare v_member uuid := public.studio_current_member(); v_role text := public.studio_current_role();
  v_loan public.studio_loans; v_owner uuid; v_late integer; v_points integer;
begin
  if v_member is null or v_role not in ('admin', 'member') then raise exception 'forbidden' using errcode = 'P0001'; end if;
  select * into v_loan from public.studio_loans where id = p_loan for update;
  if not found or v_loan.returned_at is not null then raise exception 'not_open' using errcode = 'P0001'; end if;
  select owner_member_id into v_owner from public.studio_items where id = v_loan.item_id;
  if v_member <> v_loan.member_id and v_member is distinct from v_owner and v_role <> 'admin' then
    raise exception 'forbidden' using errcode = 'P0001';
  end if;
  v_late := public.studio_today() - v_loan.due_on;
  v_points := public.studio_return_points(v_late);
  update public.studio_loans set returned_at = now(), returned_by = v_member,
    return_note = nullif(btrim(coalesce(p_note, '')), '') where id = p_loan;
  update public.studio_items set status = 'disponible', updated_at = now()
    where id = v_loan.item_id and status = 'prestado';
  insert into public.studio_trust_events(member_id, points, kind, reason, loan_id, created_by)
    values (v_loan.member_id, v_points, case when v_points > 0 then 'a_tiempo' else 'retraso' end,
      case when v_points > 0 then 'Devuelto a tiempo' else format('Devuelto con %s días de retraso', v_late) end,
      p_loan, v_member);
  return v_points;
end $$;

-- Pedir más días: solo quien lo tiene, antes de que venza y como mucho dos veces. Sin penalización.
create or replace function public.studio_extend_loan(p_loan uuid, p_due date) returns void
language plpgsql security definer set search_path = public as $$
declare v_loan public.studio_loans;
begin
  select * into v_loan from public.studio_loans where id = p_loan for update;
  if not found or v_loan.returned_at is not null or v_loan.member_id is distinct from public.studio_current_member() then
    raise exception 'forbidden' using errcode = 'P0001';
  end if;
  if v_loan.due_on < public.studio_today() then raise exception 'already_late' using errcode = 'P0001'; end if;
  if v_loan.extensions >= 2 then raise exception 'too_many' using errcode = 'P0001'; end if;
  if p_due is null or p_due <= v_loan.due_on or p_due > public.studio_today() + 60 then
    raise exception 'bad_due' using errcode = 'P0001';
  end if;
  update public.studio_loans set due_on = p_due, extensions = extensions + 1 where id = p_loan;
end $$;

-- Gastar o reponer un consumible. Nunca baja de cero.
create or replace function public.studio_move_stock(p_item uuid, p_amount numeric, p_reason text) returns numeric
language plpgsql security definer set search_path = public as $$
declare v_member uuid := public.studio_current_member(); v_qty numeric;
begin
  if v_member is null or public.studio_current_role() not in ('admin', 'member') then
    raise exception 'forbidden' using errcode = 'P0001';
  end if;
  if p_amount is null or p_amount = 0 or abs(p_amount) > 100000 then raise exception 'bad_amount' using errcode = 'P0001'; end if;
  if char_length(btrim(coalesce(p_reason, ''))) < 3 then raise exception 'reason_required' using errcode = 'P0001'; end if;
  select quantity into v_qty from public.studio_items where id = p_item and consumable for update;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  if v_qty + p_amount < 0 then raise exception 'not_enough' using errcode = 'P0001'; end if;
  update public.studio_items set quantity = v_qty + p_amount, updated_at = now() where id = p_item;
  insert into public.studio_stock_moves(item_id, member_id, amount, reason) values (p_item, v_member, p_amount, btrim(p_reason));
  return v_qty + p_amount;
end $$;

-- Puntos a mano (cuota del estudio, ayudas, ajustes): solo administradores y nunca a uno mismo.
create or replace function public.studio_award_points(p_member uuid, p_points integer, p_kind text, p_reason text) returns void
language plpgsql security definer set search_path = public as $$
declare v_admin uuid := public.studio_current_member();
begin
  if public.studio_current_role() is distinct from 'admin' then raise exception 'forbidden' using errcode = 'P0001'; end if;
  if p_member = v_admin then raise exception 'self' using errcode = 'P0001'; end if;
  if p_kind not in ('cuota', 'ajuste') then raise exception 'bad_kind' using errcode = 'P0001'; end if;
  insert into public.studio_trust_events(member_id, points, kind, reason, created_by)
    values (p_member, p_points, p_kind, btrim(p_reason), v_admin);
end $$;

-- Permisos.
alter table public.studio_items enable row level security;
alter table public.studio_loans enable row level security;
alter table public.studio_stock_moves enable row level security;
alter table public.studio_trust_events enable row level security;
revoke all on public.studio_items, public.studio_loans, public.studio_stock_moves, public.studio_trust_events from anon, authenticated;

grant select on public.studio_items, public.studio_loans, public.studio_stock_moves, public.studio_trust_events to authenticated;
grant insert (id, name, category, description, location, owner_member_id, consumable, quantity, unit, created_by) on public.studio_items to authenticated;
grant update (name, category, description, location, owner_member_id, status, unit, updated_at) on public.studio_items to authenticated;
grant delete on public.studio_items to authenticated;

create policy studio_items_read on public.studio_items for select to authenticated
  using (public.studio_current_role() in ('admin', 'member'));
create policy studio_items_insert on public.studio_items for insert to authenticated
  with check (public.studio_current_role() in ('admin', 'member') and created_by = public.studio_current_member()
    and (owner_member_id is null or owner_member_id = public.studio_current_member() or public.studio_current_role() = 'admin'));
-- Editar: quien lo creó, su dueño o un admin. El estado «prestado» solo lo ponen y quitan
-- los préstamos: mientras haya uno abierto, sigue prestado; sin préstamo, no puede estarlo.
create policy studio_items_update on public.studio_items for update to authenticated
  using (public.studio_current_role() = 'admin' or created_by = public.studio_current_member() or owner_member_id = public.studio_current_member())
  with check ((status = 'prestado') = exists (
    select 1 from public.studio_loans l where l.item_id = studio_items.id and l.returned_at is null));
create policy studio_items_delete on public.studio_items for delete to authenticated
  using (public.studio_current_role() = 'admin');

create policy studio_loans_read on public.studio_loans for select to authenticated
  using (public.studio_current_role() in ('admin', 'member'));
create policy studio_stock_moves_read on public.studio_stock_moves for select to authenticated
  using (public.studio_current_role() in ('admin', 'member'));
create policy studio_trust_events_read on public.studio_trust_events for select to authenticated
  using (public.studio_current_role() in ('admin', 'member'));

revoke all on function public.studio_take_item(uuid, text, date), public.studio_return_item(uuid, text),
  public.studio_extend_loan(uuid, date), public.studio_move_stock(uuid, numeric, text),
  public.studio_award_points(uuid, integer, text, text), public.studio_trust_score(uuid) from public, anon;
grant execute on function public.studio_take_item(uuid, text, date), public.studio_return_item(uuid, text),
  public.studio_extend_loan(uuid, date), public.studio_move_stock(uuid, numeric, text),
  public.studio_award_points(uuid, integer, text, text), public.studio_trust_score(uuid) to authenticated;
