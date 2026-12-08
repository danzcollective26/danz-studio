-- El administrador pone o quita la foto de una carta desde la app.
create or replace function public.studio_admin_set_letter_photo(p_member uuid, p_photo text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if public.studio_current_role() is distinct from 'admin' then
    raise exception 'forbidden' using errcode = 'P0001';
  end if;
  if p_photo is not null and (p_photo not like 'data:image/jpeg;base64,%' or char_length(p_photo) > 600000) then
    raise exception 'foto_no_valida' using errcode = 'P0001';
  end if;
  update public.studio_welcome_letters set photo_data = p_photo where member_id = p_member;
  if not found then raise exception 'sin_carta' using errcode = 'P0001'; end if;
end $$;
revoke all on function public.studio_admin_set_letter_photo(uuid, text) from public, anon;
grant execute on function public.studio_admin_set_letter_photo(uuid, text) to authenticated;
