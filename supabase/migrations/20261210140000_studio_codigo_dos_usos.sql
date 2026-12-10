-- D065: en iPhone, Safari y la app instalada no comparten sesión. El código de invitación vale
-- para una segunda entrada durante las 24 h siguientes a la primera (el límite de dos móviles por persona sigue).
alter table public.studio_invitations add column if not exists uses smallint not null default 0;
update public.studio_invitations set uses = 1 where used_at is not null and uses = 0;

create or replace function public.studio_claim_invitation(p_code text) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_inv public.studio_invitations;
begin
  if auth.uid() is null then raise exception 'not_authenticated' using errcode = 'P0001'; end if;
  if exists (select 1 from public.studio_member_logins where user_id = auth.uid()) then
    raise exception 'already_linked' using errcode = 'P0001';
  end if;
  select * into v_inv from public.studio_invitations
    where code_hash = public.studio_hash_code(p_code) and expires_at > now()
      and (used_at is null or (uses < 2 and used_at > now() - interval '24 hours'))
    for update;
  if not found then raise exception 'invalid_invitation' using errcode = 'P0001'; end if;
  insert into public.studio_member_logins(user_id, member_id) values (auth.uid(), v_inv.member_id);
  update public.studio_invitations set used_at = coalesce(used_at, now()), uses = uses + 1 where id = v_inv.id;
  return v_inv.member_id;
end $$;
