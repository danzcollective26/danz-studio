-- Pruebas de permisos con datos sintéticos. Falla con una excepción si algo no se cumple.
\set ON_ERROR_STOP on
begin;

insert into auth.users(id) values
  ('00000000-0000-0000-0000-00000000000a'), -- admin
  ('00000000-0000-0000-0000-00000000000b'), -- miembro B
  ('00000000-0000-0000-0000-0000000000b2'), -- segunda forma de entrar de B
  ('00000000-0000-0000-0000-0000000000b3'), -- tercera (debe fallar)
  ('00000000-0000-0000-0000-00000000000c'), -- miembro C
  ('00000000-0000-0000-0000-00000000000f'); -- VIP

insert into public.studio_members(id, display_name, role) values
  ('10000000-0000-0000-0000-00000000000a', 'Admin', 'admin'),
  ('10000000-0000-0000-0000-00000000000b', 'Miembro B', 'member'),
  ('10000000-0000-0000-0000-00000000000c', 'Miembro C', 'member'),
  ('10000000-0000-0000-0000-00000000000f', 'Invitado VIP', 'vip');

insert into public.studio_member_logins(user_id, member_id) values
  ('00000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-00000000000a'),
  ('00000000-0000-0000-0000-00000000000c', '10000000-0000-0000-0000-00000000000c'),
  ('00000000-0000-0000-0000-00000000000f', '10000000-0000-0000-0000-00000000000f');
insert into public.studio_invitations(member_id, code_hash) values
  ('10000000-0000-0000-0000-00000000000b', public.studio_hash_code('PRUEBA12AB34')),
  ('10000000-0000-0000-0000-00000000000b', public.studio_hash_code('PRUEBA56CD78')),
  ('10000000-0000-0000-0000-00000000000b', public.studio_hash_code('PRUEBA90EF12'));

create or replace function pg_temp.act_as(p_user text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', p_user, true);
  execute 'set local role authenticated';
end $$;
create or replace function pg_temp.check(ok boolean, what text) returns void language plpgsql as $$
begin if not coalesce(ok, false) then raise exception 'FALLO: %', what; end if; end $$;

-- B canjea su invitación (con guiones y minúsculas) y una segunda forma de entrar.
select pg_temp.act_as('00000000-0000-0000-0000-00000000000b');
select pg_temp.check(public.studio_claim_invitation('prueba12-ab34') = '10000000-0000-0000-0000-00000000000b', 'canjear invitación');
reset role;
select pg_temp.act_as('00000000-0000-0000-0000-0000000000b2');
select pg_temp.check(public.studio_claim_invitation('PRUEBA56CD78') is not null, 'segunda forma de entrar');
reset role;

-- La tercera forma de entrar falla (D012).
select pg_temp.act_as('00000000-0000-0000-0000-0000000000b3');
do $$ begin
  perform public.studio_claim_invitation('PRUEBA90EF12');
  raise exception 'FALLO: se permitió una tercera forma de entrar';
exception when others then
  if sqlerrm like 'FALLO%' then raise; end if;
end $$;
reset role;

-- Una invitación usada no vale dos veces.
select pg_temp.act_as('00000000-0000-0000-0000-0000000000b3');
do $$ begin
  perform public.studio_claim_invitation('PRUEBA12AB34');
  raise exception 'FALLO: invitación reutilizada';
exception when others then
  if sqlerrm like 'FALLO%' then raise; end if;
end $$;
reset role;

-- B escribe notas de los tres tipos.
select pg_temp.act_as('00000000-0000-0000-0000-00000000000b');
insert into public.studio_notes(member_id, body, visibility) values
  ('10000000-0000-0000-0000-00000000000b', 'Idea pública', 'publica'),
  ('10000000-0000-0000-0000-00000000000b', 'Idea privada', 'privada'),
  ('10000000-0000-0000-0000-00000000000b', 'Solo para mí', 'solo_yo');
select pg_temp.check((select count(*) from public.studio_notes) = 3, 'el autor ve sus tres notas');
-- No puede escribir en nombre de otro.
do $$ begin
  insert into public.studio_notes(member_id, body) values ('10000000-0000-0000-0000-00000000000c', 'suplantación');
  raise exception 'FALLO: escribió una nota en nombre de otro';
exception when insufficient_privilege then null; end $$;
reset role;

-- C (miembro) solo ve la pública de B.
select pg_temp.act_as('00000000-0000-0000-0000-00000000000c');
select pg_temp.check((select count(*) from public.studio_notes) = 1, 'otro miembro solo ve la pública');
select pg_temp.check((select count(*) from public.studio_members) = 4, 'los miembros ven al colectivo');
update public.studio_notes set body = 'editado por C';
reset role;
select pg_temp.check((select count(*) from public.studio_notes where body = 'editado por C') = 0, 'nadie edita notas ajenas');

-- El VIP no ve notas ni al resto de miembros y no puede escribir notas internas.
select pg_temp.act_as('00000000-0000-0000-0000-00000000000f');
select pg_temp.check((select count(*) from public.studio_notes) = 0, 'el VIP no ve notas internas');
select pg_temp.check((select count(*) from public.studio_members) = 1, 'el VIP solo se ve a sí mismo');
do $$ begin
  insert into public.studio_notes(member_id, body) values ('10000000-0000-0000-0000-00000000000f', 'nota vip');
  raise exception 'FALLO: el VIP escribió una nota interna';
exception when insufficient_privilege then null; end $$;
reset role;

-- Sin sesión no se ve nada.
set local role anon;
do $$ begin
  perform count(*) from public.studio_notes;
  raise exception 'FALLO: anónimo leyó notas';
exception when insufficient_privilege then null; end $$;
reset role;

-- Invitaciones: solo el admin las crea; nadie lee la tabla.
select pg_temp.act_as('00000000-0000-0000-0000-00000000000c');
do $$ begin
  perform public.studio_create_invitation('10000000-0000-0000-0000-00000000000c');
  raise exception 'FALLO: un miembro creó una invitación';
exception when others then
  if sqlerrm like 'FALLO%' then raise; end if;
end $$;
do $$ begin
  perform count(*) from public.studio_invitations;
  raise exception 'FALLO: un miembro leyó invitaciones';
exception when insufficient_privilege then null; end $$;
reset role;
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a');
select pg_temp.check(length(public.studio_create_invitation('10000000-0000-0000-0000-00000000000c')) = 12, 'el admin crea invitaciones');
reset role;

-- Personalización: cada uno la suya.
select pg_temp.act_as('00000000-0000-0000-0000-00000000000b');
insert into public.studio_agent_settings(member_id, settings) values ('10000000-0000-0000-0000-00000000000b', '{"agentName":"Bicho"}');
do $$ begin
  insert into public.studio_agent_settings(member_id, settings) values ('10000000-0000-0000-0000-00000000000c', '{}');
  raise exception 'FALLO: personalizó el agente de otro';
exception when insufficient_privilege then null; end $$;
reset role;
select pg_temp.act_as('00000000-0000-0000-0000-00000000000c');
select pg_temp.check((select count(*) from public.studio_agent_settings) = 0, 'no ve la personalización ajena');
reset role;

-- Pizarra: miembros leen y mueven; VIP no; nadie crea tarjetas desde el navegador.
insert into public.studio_board_items(id, title) values ('20000000-0000-0000-0000-000000000001', 'Tarjeta de prueba');
select pg_temp.act_as('00000000-0000-0000-0000-00000000000c');
select pg_temp.check((select count(*) from public.studio_board_items) = 1, 'un miembro ve la pizarra');
update public.studio_board_items set board_column = 'debate';
do $$ begin
  insert into public.studio_board_items(title) values ('creada desde el navegador');
  raise exception 'FALLO: un miembro creó una tarjeta';
exception when insufficient_privilege then null; end $$;
do $$ begin
  update public.studio_board_items set title = 'cambiado';
  raise exception 'FALLO: un miembro cambió el título';
exception when insufficient_privilege then null; end $$;
select pg_temp.check((select count(*) from public.studio_agent_runs) = 0, 'un miembro no ve el registro de costes');
reset role;
select pg_temp.check((select board_column from public.studio_board_items) = 'debate', 'un miembro mueve tarjetas');
select pg_temp.act_as('00000000-0000-0000-0000-00000000000f');
select pg_temp.check((select count(*) from public.studio_board_items) = 0, 'el VIP no ve la pizarra');
reset role;

-- Cartas y misiones: cada uno la suya; el admin ve el progreso; nadie cambia el texto.
insert into public.studio_welcome_letters(member_id, title, body) values
  ('10000000-0000-0000-0000-00000000000b', 'Para B', 'Hola B'),
  ('10000000-0000-0000-0000-00000000000c', 'Para C', 'Hola C');
insert into public.studio_tasks(id, member_id, title, steps) values
  ('30000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-00000000000c', 'Misión C', '[{"title":"uno"}]');
select pg_temp.act_as('00000000-0000-0000-0000-00000000000b');
select pg_temp.check((select count(*) from public.studio_welcome_letters) = 1, 'cada uno ve solo su carta');
select pg_temp.check((select count(*) from public.studio_tasks) = 0, 'no ve misiones ajenas');
update public.studio_tasks set done_steps = '[0]';
do $$ begin
  update public.studio_welcome_letters set body = 'cambiado';
  raise exception 'FALLO: un miembro cambió el texto de su carta';
exception when insufficient_privilege then null; end $$;
reset role;
select pg_temp.check((select done_steps from public.studio_tasks) = '[]'::jsonb, 'nadie marca misiones ajenas');
select pg_temp.act_as('00000000-0000-0000-0000-00000000000c');
update public.studio_tasks set done_steps = '[0]', completed_at = now();
update public.studio_welcome_letters set seen_at = now();
reset role;
select pg_temp.check((select done_steps from public.studio_tasks) = '[0]'::jsonb, 'cada uno marca su misión');
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a');
select pg_temp.check((select count(*) from public.studio_welcome_letters where seen_at is not null) = 1, 'el admin ve quién ha leído');
reset role;

-- Adjuntos: el autor sube a su nota; quien ve la nota ve el adjunto; nadie más.
select pg_temp.act_as('00000000-0000-0000-0000-00000000000b');
insert into public.studio_notes(id, member_id, body, visibility) values
  ('40000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-00000000000b', 'Audio público', 'publica'),
  ('40000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-00000000000b', 'Audio privado', 'privada');
insert into storage.objects(bucket_id, name) values
  ('studio-adjuntos', '10000000-0000-0000-0000-00000000000b/40000000-0000-0000-0000-000000000001/audio.ogg'),
  ('studio-adjuntos', '10000000-0000-0000-0000-00000000000b/40000000-0000-0000-0000-000000000002/audio.ogg');
do $$ begin
  insert into storage.objects(bucket_id, name) values ('studio-adjuntos', '10000000-0000-0000-0000-00000000000c/40000000-0000-0000-0000-000000000001/x.ogg');
  raise exception 'FALLO: subió un adjunto a nombre de otro';
exception when insufficient_privilege then null; end $$;
reset role;
select pg_temp.act_as('00000000-0000-0000-0000-00000000000c');
select pg_temp.check((select count(*) from storage.objects) = 1, 'otro miembro solo ve el adjunto de la nota pública');
do $$ begin
  insert into storage.objects(bucket_id, name) values ('studio-adjuntos', '10000000-0000-0000-0000-00000000000b/40000000-0000-0000-0000-000000000001/y.ogg');
  raise exception 'FALLO: subió un adjunto a la nota de otro';
exception when insufficient_privilege then null; end $$;
reset role;
select pg_temp.act_as('00000000-0000-0000-0000-00000000000f');
select pg_temp.check((select count(*) from storage.objects) = 0, 'el VIP no ve adjuntos');
reset role;

-- Código del atajo: se crea para uno mismo, se guarda solo el hash, nadie lee la tabla.
select pg_temp.act_as('00000000-0000-0000-0000-00000000000b');
select pg_temp.check(left(public.studio_new_capture_token(), 5) = 'danz_', 'un miembro crea su código');
select pg_temp.check(public.studio_has_capture_token(), 'consta que tiene código');
do $$ begin
  perform count(*) from public.studio_capture_tokens;
  raise exception 'FALLO: un miembro leyó la tabla de códigos';
exception when insufficient_privilege then null; end $$;
reset role;
select pg_temp.check((select count(*) from public.studio_capture_tokens where token_hash like 'danz_%') = 0, 'solo se guarda el hash');
select pg_temp.act_as('00000000-0000-0000-0000-00000000000f');
do $$ begin
  perform public.studio_new_capture_token();
  raise exception 'FALLO: un VIP creó un código';
exception when others then
  if sqlerrm like 'FALLO%' then raise; end if;
end $$;
reset role;

-- Foto de carta: solo el admin la pone.
select pg_temp.act_as('00000000-0000-0000-0000-00000000000b');
do $$ begin
  perform public.studio_admin_set_letter_photo('10000000-0000-0000-0000-00000000000b', 'data:image/jpeg;base64,AAAA');
  raise exception 'FALLO: un miembro puso una foto';
exception when others then if sqlerrm like 'FALLO%' then raise; end if; end $$;
reset role;
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a');
select public.studio_admin_set_letter_photo('10000000-0000-0000-0000-00000000000b', 'data:image/jpeg;base64,AAAA');
do $$ begin
  perform public.studio_admin_set_letter_photo('10000000-0000-0000-0000-00000000000b', 'javascript:alert(1)');
  raise exception 'FALLO: se aceptó una foto no válida';
exception when others then if sqlerrm like 'FALLO%' then raise; end if; end $$;
reset role;
select pg_temp.check((select photo_data from public.studio_welcome_letters where member_id = '10000000-0000-0000-0000-00000000000b') = 'data:image/jpeg;base64,AAAA', 'el admin pone la foto');

-- Agente personal: la conversación es solo de cada miembro; ni el admin la lee y nadie la escribe desde el navegador.
insert into public.studio_agent_messages(member_id, role, content) values
  ('10000000-0000-0000-0000-00000000000b', 'user', 'Algo que solo es mío'),
  ('10000000-0000-0000-0000-00000000000c', 'user', 'Lo de C');
select pg_temp.act_as('00000000-0000-0000-0000-00000000000b');
select pg_temp.check((select count(*) from public.studio_agent_messages) = 1, 'B solo ve su conversación');
do $$ begin
  insert into public.studio_agent_messages(member_id, role, content) values ('10000000-0000-0000-0000-00000000000b', 'assistant', 'falso');
  raise exception 'FALLO: se escribió un mensaje del agente desde el navegador';
exception when others then if sqlerrm like 'FALLO%' then raise; end if; end $$;
delete from public.studio_agent_messages where member_id = '10000000-0000-0000-0000-00000000000c';
reset role;
select pg_temp.check((select count(*) from public.studio_agent_messages where member_id = '10000000-0000-0000-0000-00000000000c') = 1, 'B no borra la conversación de C');
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a');
select pg_temp.check((select count(*) from public.studio_agent_messages) = 0, 'el admin no lee conversaciones ajenas');
reset role;
select pg_temp.act_as('00000000-0000-0000-0000-00000000000b');
delete from public.studio_agent_messages;
reset role;
select pg_temp.check((select count(*) from public.studio_agent_messages where member_id = '10000000-0000-0000-0000-00000000000b') = 0, 'B borra su conversación');

rollback;
\echo 'Permisos OK'
