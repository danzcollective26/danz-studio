-- EJEMPLO. No guardes aquí nombres reales ni códigos: copia este archivo fuera
-- de Git, rellénalo y ejecútalo en el editor SQL del proyecto Supabase de Studio.

-- 1) Primer administrador.
insert into public.studio_members (display_name, role, areas)
values ('NOMBRE_ADMIN', 'admin', array['foto y vídeo', 'apps'])
returning id;

-- 2) Invitación para ese administrador (cambia CODIGO_SECRETO por 12 letras/números
--    que solo tú conozcas; se guarda su hash, nunca el código).
insert into public.studio_invitations (member_id, code_hash)
values ('ID_DEVUELTO_ARRIBA', public.studio_hash_code('CODIGO_SECRETO'));

-- 3) El resto de miembros se crean igual con role 'member'. Sus invitaciones
--    las genera el administrador desde la app (función studio_create_invitation).
