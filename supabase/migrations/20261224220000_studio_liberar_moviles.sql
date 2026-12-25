-- D084: el administrador puede liberar los móviles de un miembro cuando ya ha entrado en tres.
-- Quita el vínculo de esos móviles y sus avisos (por si uno se ha perdido): no borra notas, chats ni
-- nada suyo. Para volver a entrar hace falta un código que no haya caducado. Nadie puede liberarse a sí mismo (se quedaría fuera).
create or replace function public.studio_free_logins(p_member uuid) returns integer
language plpgsql security definer set search_path = public as $$
declare v_n integer;
begin
  if public.studio_current_role() is distinct from 'admin' then raise exception 'forbidden' using errcode = 'P0001'; end if;
  if p_member = public.studio_current_member() then raise exception 'self' using errcode = 'P0001'; end if;
  delete from public.studio_member_logins where member_id = p_member;
  get diagnostics v_n = row_count;
  delete from public.studio_push_subscriptions where member_id = p_member;
  return v_n;
end $$;
revoke all on function public.studio_free_logins(uuid) from public, anon;
grant execute on function public.studio_free_logins(uuid) to authenticated;
