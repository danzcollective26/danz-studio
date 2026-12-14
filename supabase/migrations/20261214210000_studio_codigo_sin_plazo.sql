-- D077: en iPhone, Safari y la app instalada no comparten sesión, y la gente instala la app días
-- después de entrar en Safari. El código personal vale mientras no caduque, y cada miembro puede
-- tener hasta tres formas de entrar (por ejemplo Safari, la app instalada y otro móvil). No se borra nada.

create or replace function public.studio_limit_logins() returns trigger
language plpgsql set search_path = public as $$
begin
  perform pg_advisory_xact_lock(hashtext(new.member_id::text));
  if (select count(*) from public.studio_member_logins where member_id = new.member_id) >= 3 then
    raise exception 'max_logins' using errcode = 'P0001';
  end if;
  return new;
end $$;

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
    order by expires_at desc limit 1
    for update;
  if not found then raise exception 'invalid_invitation' using errcode = 'P0001'; end if;
  insert into public.studio_member_logins(user_id, member_id) values (auth.uid(), v_inv.member_id);
  update public.studio_invitations set used_at = coalesce(used_at, now()), uses = least(uses + 1, 30000) where id = v_inv.id;
  return v_inv.member_id;
end $$;
