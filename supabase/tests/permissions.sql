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

-- Un tercer móvil también puede entrar (D012, D077); no se borra ninguna sesión.
select pg_temp.act_as('00000000-0000-0000-0000-0000000000b3');
select pg_temp.check(public.studio_claim_invitation('PRUEBA90EF12') is not null, 'un tercer móvil puede entrar');
reset role;
select pg_temp.check((select count(*) = 3 from public.studio_member_logins where member_id = '10000000-0000-0000-0000-00000000000b'), 'B tiene tres formas de entrar');
delete from public.studio_member_logins where user_id = '00000000-0000-0000-0000-0000000000b3';

-- Un código caducado no vale.
update public.studio_invitations set expires_at = now() - interval '1 minute' where code_hash = public.studio_hash_code('PRUEBA12AB34');
select pg_temp.act_as('00000000-0000-0000-0000-0000000000b3');
do $$ begin
  perform public.studio_claim_invitation('PRUEBA12AB34');
  raise exception 'FALLO: valió un código caducado';
exception when others then
  if sqlerrm like 'FALLO%' then raise; end if;
end $$;
reset role;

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

-- Material y préstamos (D056).
select pg_temp.act_as('00000000-0000-0000-0000-00000000000b');
insert into public.studio_items(id, name, category, created_by) values
  ('20000000-0000-0000-0000-000000000001', 'Altavoz', 'sonido', '10000000-0000-0000-0000-00000000000b');
insert into public.studio_items(id, name, category, consumable, quantity, unit, created_by) values
  ('20000000-0000-0000-0000-000000000002', 'Filamento PLA negro', 'filamento', true, 1000, 'g', '10000000-0000-0000-0000-00000000000b');
do $$ begin
  insert into public.studio_items(name, created_by) values ('Ajeno', '10000000-0000-0000-0000-00000000000c');
  raise exception 'FALLO: creó material en nombre de otro';
exception when others then if sqlerrm like 'FALLO%' then raise; end if; end $$;
do $$ begin
  perform public.studio_take_item('20000000-0000-0000-0000-000000000001', '  ', public.studio_today() + 3);
  raise exception 'FALLO: préstamo sin motivo';
exception when others then if sqlerrm like 'FALLO%' then raise; end if; end $$;
do $$ begin
  perform public.studio_take_item('20000000-0000-0000-0000-000000000001', 'Bolo del sábado', public.studio_today() + 90);
  raise exception 'FALLO: préstamo de más de 60 días';
exception when others then if sqlerrm like 'FALLO%' then raise; end if; end $$;
select pg_temp.check(public.studio_take_item('20000000-0000-0000-0000-000000000001', 'Bolo del sábado', public.studio_today() + 3) is not null, 'B se lleva el altavoz');
select pg_temp.check((select status from public.studio_items where id = '20000000-0000-0000-0000-000000000001') = 'prestado', 'el altavoz queda prestado');
do $$ begin
  update public.studio_items set status = 'disponible' where id = '20000000-0000-0000-0000-000000000001';
  raise exception 'FALLO: quitó el préstamo a mano';
exception when others then if sqlerrm like 'FALLO%' then raise; end if; end $$;
do $$ begin
  update public.studio_items set quantity = 99999 where id = '20000000-0000-0000-0000-000000000002';
  raise exception 'FALLO: cambió la cantidad sin registrar el gasto';
exception when others then if sqlerrm like 'FALLO%' then raise; end if; end $$;
select pg_temp.check(public.studio_move_stock('20000000-0000-0000-0000-000000000002', -250, 'Piezas para la expo') = 750, 'gasta filamento');
do $$ begin
  perform public.studio_move_stock('20000000-0000-0000-0000-000000000002', -5000, 'Demasiado');
  raise exception 'FALLO: el consumible bajó de cero';
exception when others then if sqlerrm like 'FALLO%' then raise; end if; end $$;
do $$ begin
  perform public.studio_take_item('20000000-0000-0000-0000-000000000002', 'Llevármelo', public.studio_today() + 1);
  raise exception 'FALLO: se prestó un consumible';
exception when others then if sqlerrm like 'FALLO%' then raise; end if; end $$;
select public.studio_extend_loan((select id from public.studio_loans where returned_at is null and item_id = '20000000-0000-0000-0000-000000000001'), public.studio_today() + 5);
select pg_temp.check((select extensions from public.studio_loans where item_id = '20000000-0000-0000-0000-000000000001' and returned_at is null) = 1, 'B pide más días');
reset role;

-- C no puede llevárselo ni devolverlo por B; tampoco ampliarlo.
select pg_temp.act_as('00000000-0000-0000-0000-00000000000c');
do $$ begin
  perform public.studio_take_item('20000000-0000-0000-0000-000000000001', 'Lo quiero yo', public.studio_today() + 2);
  raise exception 'FALLO: se prestó algo ya prestado';
exception when others then if sqlerrm like 'FALLO%' then raise; end if; end $$;
do $$ begin
  perform public.studio_return_item((select id from public.studio_loans where returned_at is null and item_id = '20000000-0000-0000-0000-000000000001'));
  raise exception 'FALLO: C devolvió el préstamo de B';
exception when others then if sqlerrm like 'FALLO%' then raise; end if; end $$;
do $$ begin
  perform public.studio_extend_loan((select id from public.studio_loans where returned_at is null and item_id = '20000000-0000-0000-0000-000000000001'), public.studio_today() + 9);
  raise exception 'FALLO: C amplió el préstamo de B';
exception when others then if sqlerrm like 'FALLO%' then raise; end if; end $$;
select pg_temp.check((select count(*) from public.studio_loans) = 1, 'C ve quién tiene qué');
reset role;

-- B lo devuelve a tiempo: +2.
select pg_temp.act_as('00000000-0000-0000-0000-00000000000b');
select pg_temp.check(public.studio_return_item((select id from public.studio_loans where returned_at is null and item_id = '20000000-0000-0000-0000-000000000001'), 'Perfecto') = 2, 'devolución a tiempo suma 2');
select pg_temp.check(public.studio_trust_score('10000000-0000-0000-0000-00000000000b') = 12, 'B tiene 12 puntos');
-- Se lo vuelve a llevar y lo devuelve con 5 días de retraso: -2.
select public.studio_take_item('20000000-0000-0000-0000-000000000001', 'Grabación', public.studio_today() + 1);
reset role;
update public.studio_loans set due_on = public.studio_today() - 5 where returned_at is null;
select pg_temp.act_as('00000000-0000-0000-0000-00000000000b');
do $$ begin
  perform public.studio_extend_loan((select id from public.studio_loans where returned_at is null), public.studio_today() + 3);
  raise exception 'FALLO: amplió un préstamo ya vencido';
exception when others then if sqlerrm like 'FALLO%' then raise; end if; end $$;
select pg_temp.check(public.studio_return_item((select id from public.studio_loans where returned_at is null)) = -2, 'cinco días tarde resta 2');
select pg_temp.check(public.studio_trust_score('10000000-0000-0000-0000-00000000000b') = 10, 'B vuelve a 10');
do $$ begin
  perform public.studio_award_points('10000000-0000-0000-0000-00000000000c', 3, 'cuota', 'Cuota pagada');
  raise exception 'FALLO: un miembro dio puntos';
exception when others then if sqlerrm like 'FALLO%' then raise; end if; end $$;
do $$ begin
  delete from public.studio_items where id = '20000000-0000-0000-0000-000000000001';
  if found then raise exception 'FALLO: un miembro borró material'; end if;
end $$;
reset role;

-- Admin: puntos por la cuota, nunca a sí mismo.
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a');
select public.studio_award_points('10000000-0000-0000-0000-00000000000b', 3, 'cuota', 'Cuota de diciembre a tiempo');
do $$ begin
  perform public.studio_award_points('10000000-0000-0000-0000-00000000000a', 5, 'ajuste', 'Para mí');
  raise exception 'FALLO: el admin se dio puntos';
exception when others then if sqlerrm like 'FALLO%' then raise; end if; end $$;
do $$ begin
  perform public.studio_award_points('10000000-0000-0000-0000-00000000000b', 50, 'ajuste', 'Muchos');
  raise exception 'FALLO: más de 5 puntos de golpe';
exception when others then if sqlerrm like 'FALLO%' then raise; end if; end $$;
reset role;
select pg_temp.check(public.studio_trust_score('10000000-0000-0000-0000-00000000000b') = 13, 'B suma la cuota');

-- El VIP no ve el material.
select pg_temp.act_as('00000000-0000-0000-0000-00000000000f');
select pg_temp.check((select count(*) from public.studio_items) = 0, 'el VIP no ve material');
do $$ begin
  perform public.studio_take_item('20000000-0000-0000-0000-000000000001', 'Soy VIP', public.studio_today() + 1);
  raise exception 'FALLO: el VIP se llevó material';
exception when others then if sqlerrm like 'FALLO%' then raise; end if; end $$;
reset role;

-- Reuniones (D057).
insert into public.studio_board_items(id, title, board_column) values ('30000000-0000-0000-0000-000000000001', 'Fiesta de fin de año', 'debate');
select pg_temp.act_as('00000000-0000-0000-0000-00000000000b');
insert into public.studio_meetings(id, title, scheduled_at, created_by) values
  ('40000000-0000-0000-0000-000000000001', 'Reunión de diciembre', now(), '10000000-0000-0000-0000-00000000000b');
insert into public.studio_meeting_points(id, meeting_id, position, title, board_item_id, minutes) values
  ('41000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000001', 1, 'Fiesta de fin de año', '30000000-0000-0000-0000-000000000001', 10),
  ('41000000-0000-0000-0000-000000000002', '40000000-0000-0000-0000-000000000001', 2, 'Cuota del estudio', null, 5);
do $$ begin
  insert into public.studio_meetings(title, scheduled_at, created_by) values ('Falsa', now(), '10000000-0000-0000-0000-00000000000c');
  raise exception 'FALLO: creó una reunión en nombre de otro';
exception when others then if sqlerrm like 'FALLO%' then raise; end if; end $$;
select public.studio_meeting_start('40000000-0000-0000-0000-000000000001');
select pg_temp.check((select current_point from public.studio_meetings where id = '40000000-0000-0000-0000-000000000001') = '41000000-0000-0000-0000-000000000001', 'empieza por el primer punto');
update public.studio_meeting_points set outcome = 'Se hace el 27 en el estudio' where id = '41000000-0000-0000-0000-000000000001';
select public.studio_meeting_add_action('40000000-0000-0000-0000-000000000001', '41000000-0000-0000-0000-000000000001', 'Reservar equipo de sonido', '10000000-0000-0000-0000-00000000000c', public.studio_today() + 7);
do $$ begin
  perform public.studio_meeting_add_action('40000000-0000-0000-0000-000000000001', null, 'Algo para el VIP', '10000000-0000-0000-0000-00000000000f', null);
  raise exception 'FALLO: acuerdo asignado a un VIP';
exception when others then if sqlerrm like 'FALLO%' then raise; end if; end $$;
select pg_temp.check(public.studio_meeting_advance('40000000-0000-0000-0000-000000000001') = '41000000-0000-0000-0000-000000000002', 'pasa al segundo punto');
select public.studio_meeting_close('40000000-0000-0000-0000-000000000001', 'Buena reunión');
select pg_temp.check((select status from public.studio_meeting_points where id = '41000000-0000-0000-0000-000000000002') = 'hablado', 'el punto en curso queda hablado al cerrar');
update public.studio_meetings set title = 'Cambiada' where id = '40000000-0000-0000-0000-000000000001';
select pg_temp.check((select title from public.studio_meetings where id = '40000000-0000-0000-0000-000000000001') = 'Reunión de diciembre', 'una reunión cerrada no se edita');
update public.studio_meeting_points set outcome = 'Otro' where id = '41000000-0000-0000-0000-000000000001';
select pg_temp.check((select outcome from public.studio_meeting_points where id = '41000000-0000-0000-0000-000000000001') = 'Se hace el 27 en el estudio', 'el acta cerrada no se edita');
do $$ begin
  perform public.studio_meeting_add_action('40000000-0000-0000-0000-000000000001', null, 'Tarde', '10000000-0000-0000-0000-00000000000c', null);
  raise exception 'FALLO: acuerdo en reunión cerrada';
exception when others then if sqlerrm like 'FALLO%' then raise; end if; end $$;
reset role;

-- El acuerdo llega a C como misión, y C la ve.
select pg_temp.act_as('00000000-0000-0000-0000-00000000000c');
select pg_temp.check((select count(*) from public.studio_shared_tasks where title = 'Reservar equipo de sonido') = 1, 'C recibe la tarea del acuerdo');
select pg_temp.check((select count(*) from public.studio_meeting_actions) = 1, 'C ve los acuerdos');
reset role;

-- El VIP no ve reuniones.
select pg_temp.act_as('00000000-0000-0000-0000-00000000000f');
select pg_temp.check((select count(*) from public.studio_meetings) = 0, 'el VIP no ve reuniones');
do $$ begin
  perform public.studio_meeting_start('40000000-0000-0000-0000-000000000001');
  raise exception 'FALLO: el VIP empezó una reunión';
exception when others then if sqlerrm like 'FALLO%' then raise; end if; end $$;
reset role;

-- Avisos (D058): cada uno sus suscripciones; las claves no se leen desde el navegador.
select pg_temp.act_as('00000000-0000-0000-0000-00000000000b');
select public.studio_push_subscribe('https://push.example.com/b1', 'BPclavepublicadelnavegador0001', 'autenticacion1', 'Prueba');
select pg_temp.check((select count(*) from public.studio_push_subscriptions) = 1, 'B ve su suscripción');
do $$ begin
  perform p256dh from public.studio_push_subscriptions;
  raise exception 'FALLO: se leyó la clave de la suscripción';
exception when others then if sqlerrm like 'FALLO%' then raise; end if; end $$;
reset role;
select pg_temp.act_as('00000000-0000-0000-0000-00000000000c');
select pg_temp.check((select count(*) from public.studio_push_subscriptions) = 0, 'C no ve las suscripciones de B');
delete from public.studio_push_subscriptions;
-- Si C usa el mismo navegador, pasa a ser suyo.
select public.studio_push_subscribe('https://push.example.com/b1', 'BPclavepublicadelnavegador0002', 'autenticacion2', null);
reset role;
select pg_temp.check((select member_id from public.studio_push_subscriptions where endpoint = 'https://push.example.com/b1') = '10000000-0000-0000-0000-00000000000c', 'el navegador pasa a C');
select pg_temp.act_as('00000000-0000-0000-0000-00000000000f');
do $$ begin
  perform public.studio_push_subscribe('https://push.example.com/vip', 'BPclavepublicadelnavegador0003', 'autenticacion3', null);
  raise exception 'FALLO: el VIP se suscribió';
exception when others then if sqlerrm like 'FALLO%' then raise; end if; end $$;
reset role;

-- Comunicados (D059).
select pg_temp.act_as('00000000-0000-0000-0000-00000000000b');
insert into public.studio_announcements(author_id, title, body, important) values
  ('10000000-0000-0000-0000-00000000000b', 'Cambio de llaves', 'Desde el lunes la llave la tiene León.', true);
do $$ begin
  insert into public.studio_announcements(author_id, title, body) values ('10000000-0000-0000-0000-00000000000c', 'Falso', 'En nombre de otro');
  raise exception 'FALLO: comunicado en nombre de otro';
exception when others then if sqlerrm like 'FALLO%' then raise; end if; end $$;
do $$ begin
  insert into public.studio_announcement_reads(announcement_id, member_id) select id, '10000000-0000-0000-0000-00000000000c' from public.studio_announcements;
  raise exception 'FALLO: marcó como leído por otro';
exception when others then if sqlerrm like 'FALLO%' then raise; end if; end $$;
reset role;
select pg_temp.act_as('00000000-0000-0000-0000-00000000000c');
select public.studio_announcement_mark((select id from public.studio_announcements where title = 'Cambio de llaves'));
select pg_temp.check((select read_at is null from public.studio_announcement_reads where member_id = '10000000-0000-0000-0000-00000000000c'), 'abrir no es leer');
select public.studio_announcement_mark((select id from public.studio_announcements where title = 'Cambio de llaves'), true);
select public.studio_announcement_mark((select id from public.studio_announcements where title = 'Cambio de llaves'));
select pg_temp.check((select read_at is not null from public.studio_announcement_reads where member_id = '10000000-0000-0000-0000-00000000000c'), 'leído se queda leído');
delete from public.studio_announcements;
reset role;
select pg_temp.check((select count(*) from public.studio_announcements) = 1, 'C no borra el comunicado de B');
select pg_temp.act_as('00000000-0000-0000-0000-00000000000b');
select pg_temp.check((select count(*) from public.studio_announcement_reads where read_at is not null) = 1, 'B ve quién lo ha leído');
reset role;
select pg_temp.act_as('00000000-0000-0000-0000-00000000000f');
select pg_temp.check((select count(*) from public.studio_announcements) = 0, 'el VIP no ve comunicados');
reset role;

-- Contactos (D060).
select pg_temp.act_as('00000000-0000-0000-0000-00000000000b');
insert into public.studio_contacts(id, name, kind, phone, instagram, website, created_by) values
  ('50000000-0000-0000-0000-000000000001', 'Laura Foto', 'foto_video', '+34 600 000 000', 'laura.foto', 'https://laura.example', '10000000-0000-0000-0000-00000000000b');
do $$ begin
  insert into public.studio_contacts(name, website, created_by) values ('Raro', 'javascript:alert(1)', '10000000-0000-0000-0000-00000000000b');
  raise exception 'FALLO: web no segura aceptada';
exception when others then if sqlerrm like 'FALLO%' then raise; end if; end $$;
insert into public.studio_contact_reviews(contact_id, member_id, stars, comment) values ('50000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-00000000000b', 5, 'Puntual y buen rollo');
do $$ begin
  insert into public.studio_contact_reviews(contact_id, member_id, stars) values ('50000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-00000000000c', 1);
  raise exception 'FALLO: valoró en nombre de otro';
exception when others then if sqlerrm like 'FALLO%' then raise; end if; end $$;
reset role;
select pg_temp.act_as('00000000-0000-0000-0000-00000000000c');
insert into public.studio_contact_reviews(contact_id, member_id, stars) values ('50000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-00000000000c', 4);
update public.studio_contact_reviews set stars = 1 where member_id = '10000000-0000-0000-0000-00000000000b';
update public.studio_contacts set city = 'Madrid' where id = '50000000-0000-0000-0000-000000000001';
delete from public.studio_contacts;
reset role;
select pg_temp.check((select stars from public.studio_contact_reviews where member_id = '10000000-0000-0000-0000-00000000000b') = 5, 'C no cambia la valoración de B');
select pg_temp.check((select city from public.studio_contacts) = 'Madrid', 'C completa los datos');
select pg_temp.check((select count(*) from public.studio_contacts) = 1, 'C no borra el contacto de B');
select pg_temp.act_as('00000000-0000-0000-0000-00000000000f');
select pg_temp.check((select count(*) from public.studio_contacts) = 0, 'el VIP no ve contactos');
reset role;

-- Agenda (D061).
select pg_temp.act_as('00000000-0000-0000-0000-00000000000b');
insert into public.studio_events(id, title, kind, starts_at, place, created_by) values
  ('60000000-0000-0000-0000-000000000001', 'Bolo en Sala Sol', 'bolo', now() + interval '2 days', 'Sala Sol', '10000000-0000-0000-0000-00000000000b');
do $$ begin
  insert into public.studio_events(title, starts_at, ends_at, created_by) values ('Mal', now(), now() - interval '1 hour', '10000000-0000-0000-0000-00000000000b');
  raise exception 'FALLO: termina antes de empezar';
exception when others then if sqlerrm like 'FALLO%' then raise; end if; end $$;
insert into public.studio_event_rsvps(event_id, member_id, answer) values ('60000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-00000000000b', 'voy');
reset role;
select pg_temp.act_as('00000000-0000-0000-0000-00000000000c');
insert into public.studio_event_rsvps(event_id, member_id, answer) values ('60000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-00000000000c', 'quizas');
do $$ begin
  insert into public.studio_event_rsvps(event_id, member_id, answer) values ('60000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-00000000000a', 'no');
  raise exception 'FALLO: respondió por otro';
exception when others then if sqlerrm like 'FALLO%' then raise; end if; end $$;
update public.studio_events set title = 'Cambiado por C';
update public.studio_event_rsvps set answer = 'no' where member_id = '10000000-0000-0000-0000-00000000000b';
reset role;
select pg_temp.check((select title from public.studio_events) = 'Bolo en Sala Sol', 'C no edita el evento de B');
select pg_temp.check((select answer from public.studio_event_rsvps where member_id = '10000000-0000-0000-0000-00000000000b') = 'voy', 'C no cambia la respuesta de B');
select pg_temp.act_as('00000000-0000-0000-0000-00000000000f');
select pg_temp.check((select count(*) from public.studio_events) = 0, 'el VIP no ve la agenda');
reset role;

-- Bolos en la app pública (D090): solo un administrador publica; nadie escribe esas columnas a mano.
select pg_temp.act_as('00000000-0000-0000-0000-00000000000b');
do $$ begin
  perform public.studio_publish_event('60000000-0000-0000-0000-000000000001', true);
  raise exception 'FALLO: un miembro publicó un bolo';
exception when others then if sqlerrm like 'FALLO%' then raise; end if; end $$;
do $$ begin
  update public.studio_events set public_at = now() where id = '60000000-0000-0000-0000-000000000001';
  raise exception 'FALLO: un miembro escribió public_at';
exception when others then if sqlerrm like 'FALLO%' then raise; end if; end $$;
do $$ begin
  insert into public.studio_events(title, kind, starts_at, created_by, public_at) values ('Colado', 'bolo', now(), '10000000-0000-0000-0000-00000000000b', now());
  raise exception 'FALLO: un miembro creó un bolo ya publicado';
exception when others then if sqlerrm like 'FALLO%' then raise; end if; end $$;
reset role;
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a');
select public.studio_publish_event('60000000-0000-0000-0000-000000000001', true);
reset role;
select pg_temp.check((select public_at is not null and public_reviewed_at is not null from public.studio_events where id = '60000000-0000-0000-0000-000000000001'), 'el admin publica');
update public.studio_events set updated_at = now() - interval '1 day' where id = '60000000-0000-0000-0000-000000000001';
update public.studio_events set gcal_event_id = 'g1', gcal_synced_at = now() where id = '60000000-0000-0000-0000-000000000001';
select pg_temp.check((select updated_at < now() - interval '1 hour' from public.studio_events where id = '60000000-0000-0000-0000-000000000001'), 'apuntar la sincronización no cuenta como cambio');
select pg_temp.act_as('00000000-0000-0000-0000-00000000000b');
update public.studio_events set place = 'Sala Luna' where id = '60000000-0000-0000-0000-000000000001';
reset role;
select pg_temp.check((select updated_at = now() and public_at is not null from public.studio_events where id = '60000000-0000-0000-0000-000000000001'), 'cambiar el lugar cuenta como cambio y sigue publicado');
select pg_temp.act_as('00000000-0000-0000-0000-00000000000b');
update public.studio_events set kind = 'fiesta' where id = '60000000-0000-0000-0000-000000000001';
update public.studio_events set kind = 'bolo' where id = '60000000-0000-0000-0000-000000000001';
reset role;
select pg_temp.check((select public_at is null and public_reviewed_at is null and gcal_event_id is null from public.studio_events where id = '60000000-0000-0000-0000-000000000001'), 'si deja de ser bolo, hay que volver a aprobarlo');
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a');
select public.studio_publish_event('60000000-0000-0000-0000-000000000001', false);
reset role;
select pg_temp.check((select public_at is null and public_reviewed_at is not null from public.studio_events where id = '60000000-0000-0000-0000-000000000001'), 'el admin descarta');

select pg_temp.act_as('00000000-0000-0000-0000-00000000000a');
do $$ begin
  perform public.studio_noches_token();
  raise exception 'FALLO: un usuario leyó la clave de Noches';
exception when others then if sqlerrm like 'FALLO%' or sqlstate <> '42501' then raise; end if; end $$;
reset role;

-- Sello (D062).
select pg_temp.act_as('00000000-0000-0000-0000-00000000000b');
insert into public.studio_releases(id, title, artist, catalog_no, created_by) values
  ('70000000-0000-0000-0000-000000000001', 'Noche cerrada', 'León', 'DANZ001', '10000000-0000-0000-0000-00000000000b');
do $$ begin
  insert into public.studio_releases(title, artist, catalog_no, created_by) values ('Otro', 'Tomy', 'DANZ001', '10000000-0000-0000-0000-00000000000b');
  raise exception 'FALLO: número de catálogo repetido';
exception when others then if sqlerrm like 'FALLO%' then raise; end if; end $$;
reset role;
select pg_temp.act_as('00000000-0000-0000-0000-00000000000c');
update public.studio_releases set stage = 'master' where id = '70000000-0000-0000-0000-000000000001';
delete from public.studio_releases;
reset role;
select pg_temp.check((select stage from public.studio_releases) = 'master', 'C ayuda a mover la fase');
select pg_temp.check((select count(*) from public.studio_releases) = 1, 'C no borra el lanzamiento de B');
select pg_temp.act_as('00000000-0000-0000-0000-00000000000f');
select pg_temp.check((select count(*) from public.studio_releases) = 0, 'el VIP no ve el sello');
reset role;

-- Estreno (D063): opiniones, uso, llamadas y apoyos.
select pg_temp.act_as('00000000-0000-0000-0000-00000000000b');
insert into public.studio_feedback(member_id, body, screen, mood) values ('10000000-0000-0000-0000-00000000000b', 'La Mesa mola', 'mesa', 'bien');
do $$ begin
  insert into public.studio_feedback(member_id, body) values ('10000000-0000-0000-0000-00000000000c', 'Suplantado');
  raise exception 'FALLO: opinó en nombre de otro';
exception when others then if sqlerrm like 'FALLO%' then raise; end if; end $$;
select public.studio_track('mesa');
select public.studio_track('mesa');
select public.studio_track('Mal Nombre!');
select pg_temp.check((select count(*) from public.studio_activity) = 0, 'un miembro no ve el uso de nadie');
do $$ begin
  perform * from public.studio_estreno();
  raise exception 'FALLO: un miembro abrió el panel del estreno';
exception when others then if sqlerrm like 'FALLO%' then raise; end if; end $$;
insert into public.studio_calls(id, started_by, kind) values ('80000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-00000000000b', 'voz');
reset role;
select pg_temp.act_as('00000000-0000-0000-0000-00000000000c');
select pg_temp.check((select count(*) from public.studio_feedback) = 0, 'C no lee la opinión de B');
select pg_temp.check((select count(*) from public.studio_calls) = 1, 'C ve la llamada abierta');
update public.studio_calls set ended_at = now();
reset role;
select pg_temp.check((select ended_at from public.studio_calls) is null, 'C no cuelga la llamada de B');
select pg_temp.check((select room from public.studio_calls) like 'DANZStudio-%', 'la sala tiene nombre propio');
select pg_temp.check((select visits from public.studio_activity where screen = 'mesa') = 2, 'el uso se cuenta');
select pg_temp.check((select count(*) from public.studio_activity) = 1, 'nombres raros no se guardan');
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a');
select pg_temp.check((select count(*) from public.studio_feedback) = 1, 'el admin lee las opiniones');
select pg_temp.check((select count(*) from public.studio_estreno()) >= 3, 'el admin ve el panel del estreno');
reset role;
select pg_temp.act_as('00000000-0000-0000-0000-00000000000f');
select public.studio_track('mesa');
select pg_temp.check((select count(*) from public.studio_calls) = 0, 'el VIP no ve llamadas');
reset role;
select pg_temp.check((select count(*) from public.studio_activity where member_id = '10000000-0000-0000-0000-00000000000f') = 0, 'el VIP no deja rastro de uso');

-- Respuestas y penalización (D064).
select pg_temp.act_as('00000000-0000-0000-0000-00000000000b');
do $$ begin
  insert into public.studio_announcements(author_id, title, body, deadline, penalty) values ('10000000-0000-0000-0000-00000000000b', 'Mal', 'x', now() + interval '1 day', true);
  raise exception 'FALLO: un miembro puso penalización';
exception when others then if sqlerrm like 'FALLO%' then raise; end if; end $$;
reset role;
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a');
insert into public.studio_announcements(id, author_id, title, body, options, deadline, penalty) values
  ('90000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-00000000000a', '¿Vienes el sábado?', 'Montaje', array['Voy', 'No puedo'], now() + interval '1 day', true);
do $$ begin
  insert into public.studio_announcements(author_id, title, body, deadline) values ('10000000-0000-0000-0000-00000000000a', 'Ya', 'x', now() + interval '5 minutes');
  raise exception 'FALLO: plazo demasiado corto aceptado';
exception when others then if sqlerrm like 'FALLO%' then raise; end if; end $$;
reset role;
select pg_temp.act_as('00000000-0000-0000-0000-00000000000b');
select public.studio_announcement_answer('90000000-0000-0000-0000-000000000001', 0);
do $$ begin
  perform public.studio_announcement_answer('90000000-0000-0000-0000-000000000001', 7);
  raise exception 'FALLO: opción inexistente aceptada';
exception when others then if sqlerrm like 'FALLO%' then raise; end if; end $$;
do $$ begin
  perform public.studio_penalize_overdue();
  raise exception 'FALLO: un miembro lanzó la penalización';
exception when others then if sqlerrm like 'FALLO%' then raise; end if; end $$;
do $$ begin
  perform public.studio_backup_export();
  raise exception 'FALLO: un miembro descargó la copia';
exception when others then if sqlerrm like 'FALLO%' then raise; end if; end $$;
reset role;
update public.studio_announcements set deadline = now() - interval '1 minute' where id = '90000000-0000-0000-0000-000000000001';
select pg_temp.check(public.studio_penalize_overdue() >= 1, 'se penaliza a quien no respondió');
select pg_temp.check((select count(*) from public.studio_trust_events where announcement_id = '90000000-0000-0000-0000-000000000001' and member_id = '10000000-0000-0000-0000-00000000000b') = 0, 'quien respondió no pierde puntos');
select pg_temp.check((select count(*) from public.studio_trust_events where announcement_id = '90000000-0000-0000-0000-000000000001' and member_id = '10000000-0000-0000-0000-00000000000c') = 1, 'C pierde un punto');
select pg_temp.check((select count(*) from public.studio_trust_events where announcement_id = '90000000-0000-0000-0000-000000000001' and member_id = '10000000-0000-0000-0000-00000000000a') = 0, 'el autor no se penaliza');
select pg_temp.check(public.studio_penalize_overdue() = 0, 'no se penaliza dos veces');

-- Copias (D064).
select pg_temp.check(public.studio_backup_snapshot() > 0, 'copia nocturna');
select pg_temp.check((select data ? 'studio_agent_messages' from public.studio_backups order by id desc limit 1), 'la copia interna lo guarda todo');
select pg_temp.act_as('00000000-0000-0000-0000-00000000000b');
do $$ begin
  perform count(*) from public.studio_backups;
  raise exception 'FALLO: un miembro leyó las copias internas';
exception when others then if sqlerrm like 'FALLO%' then raise; end if; end $$;
reset role;
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a');
select pg_temp.check(not (public.studio_backup_export()->'tables' ? 'studio_agent_messages'), 'la descarga no lleva chats con el agente');
select pg_temp.check(not exists (select 1 from jsonb_array_elements(public.studio_backup_export()->'tables'->'studio_notes') n where n->>'visibility' <> 'publica'), 'la descarga solo lleva notas para todos');
select pg_temp.check((select count(*) from public.studio_backup_status()) = 1, 'el admin ve el estado de las copias');
-- Copia fuera de Supabase (D093): solo un admin pone la llave, y solo la pública.
select public.studio_offsite_set_key(jsonb_build_object('kty', 'RSA', 'e', 'AQAB', 'n', repeat('A', 683)));
select pg_temp.check((select has_key and not connected from public.studio_offsite_status()), 'el admin pone la llave');
do $$ begin
  perform public.studio_offsite_set_key(jsonb_build_object('kty', 'RSA', 'e', 'AQAB', 'n', repeat('A', 683), 'd', 'x'));
  raise exception 'FALLO: aceptó una llave privada';
exception when others then if sqlerrm like 'FALLO%' then raise; end if; end $$;
do $$ begin
  perform public.studio_offsite_data();
  raise exception 'FALLO: se pidió la copia desde el navegador';
exception when others then if sqlerrm like 'FALLO%' then raise; end if; end $$;
do $$ begin
  update public.studio_offsite_backup set repository_id = '1';
  raise exception 'FALLO: se cambió el destino desde el navegador';
exception when others then if sqlerrm like 'FALLO%' then raise; end if; end $$;
reset role;
select pg_temp.check(not (public.studio_offsite_data()->'tables' ? 'studio_agent_messages'), 'la copia de fuera no lleva chats');
select pg_temp.act_as('00000000-0000-0000-0000-00000000000b');
do $$ begin
  perform public.studio_offsite_set_key(jsonb_build_object('kty', 'RSA', 'e', 'AQAB', 'n', repeat('B', 683)));
  raise exception 'FALLO: un miembro cambió la llave de las copias';
exception when others then if sqlerrm like 'FALLO%' then raise; end if; end $$;
do $$ begin
  perform * from public.studio_offsite_status();
  raise exception 'FALLO: un miembro vio el estado de la copia de fuera';
exception when others then if sqlerrm like 'FALLO%' then raise; end if; end $$;
reset role;

-- El código vale en Safari y días después en la app instalada (D065, D077).
insert into auth.users(id) values ('00000000-0000-0000-0000-0000000000d1'), ('00000000-0000-0000-0000-0000000000d2'), ('00000000-0000-0000-0000-0000000000d3');
insert into public.studio_members(id, display_name, role) values ('10000000-0000-0000-0000-0000000000d0', 'D', 'member');
insert into public.studio_invitations(member_id, code_hash) values ('10000000-0000-0000-0000-0000000000d0', public.studio_hash_code('DOSUSOS12345'));
select pg_temp.act_as('00000000-0000-0000-0000-0000000000d1');
select pg_temp.check(public.studio_claim_invitation('DOSUSOS12345') is not null, 'primer uso en Safari');
reset role;
update public.studio_invitations set used_at = now() - interval '5 days' where code_hash = public.studio_hash_code('DOSUSOS12345');
update public.studio_member_logins set created_at = now() - interval '5 days' where user_id = '00000000-0000-0000-0000-0000000000d1';
select pg_temp.act_as('00000000-0000-0000-0000-0000000000d2');
select pg_temp.check(public.studio_claim_invitation('DOSUSOS12345') is not null, 'cinco días después, en la app instalada');
reset role;
select pg_temp.act_as('00000000-0000-0000-0000-0000000000d3');
select pg_temp.check(public.studio_claim_invitation('DOSUSOS12345') is not null, 'en un tercer móvil');
reset role;
insert into auth.users(id) values ('00000000-0000-0000-0000-0000000000d4');
select pg_temp.act_as('00000000-0000-0000-0000-0000000000d4');
do $$ begin
  perform public.studio_claim_invitation('DOSUSOS12345');
  raise exception 'FALLO: entró en un cuarto móvil';
exception when others then if sqlerrm like 'FALLO%' then raise; end if; end $$;
reset role;
select pg_temp.check((select count(*) = 3 from public.studio_member_logins where member_id = '10000000-0000-0000-0000-0000000000d0'), 'tres móviles como mucho');

-- Liberar móviles (D084): solo el administrador, nunca a sí mismo, y sin borrar nada de la persona.
select pg_temp.act_as('00000000-0000-0000-0000-0000000000d1');
do $$ begin
  perform public.studio_free_logins('10000000-0000-0000-0000-0000000000d0');
  raise exception 'FALLO: un miembro liberó móviles';
exception when others then if sqlerrm like 'FALLO%' then raise; end if; end $$;
insert into public.studio_notes(member_id, body, visibility) values ('10000000-0000-0000-0000-0000000000d0', 'sigue aquí', 'solo_yo');
reset role;
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a');
do $$ begin
  perform public.studio_free_logins('10000000-0000-0000-0000-00000000000a');
  raise exception 'FALLO: el admin se liberó a sí mismo';
exception when others then if sqlerrm like 'FALLO%' then raise; end if; end $$;
select pg_temp.check(public.studio_free_logins('10000000-0000-0000-0000-0000000000d0') = 3, 'el admin libera los tres móviles de D');
reset role;
select pg_temp.check((select count(*) = 1 from public.studio_notes where member_id = '10000000-0000-0000-0000-0000000000d0'), 'liberar móviles no borra las notas');
select pg_temp.check((select count(*) > 0 from public.studio_member_logins where member_id = '10000000-0000-0000-0000-00000000000b'), 'los móviles de otros siguen igual');
select pg_temp.act_as('00000000-0000-0000-0000-0000000000d4');
select pg_temp.check(public.studio_claim_invitation('DOSUSOS12345') is not null, 'D vuelve a entrar con su código');
reset role;

-- Mesa viva (D066): proponer ideas e hilos.
select pg_temp.act_as('00000000-0000-0000-0000-00000000000b');
select pg_temp.check(public.studio_propose_idea('Fiesta en barco', 'Una DANZERS flotante', 'DANZERS', false) is not null, 'B propone idea con su nombre');
select pg_temp.check(public.studio_propose_idea('Idea secreta', '', null, true) is not null, 'B propone idea anónima');
reset role;
select pg_temp.check((select author_id from public.studio_board_items where title = 'Fiesta en barco') = '10000000-0000-0000-0000-00000000000b', 'la idea lleva su autor');
select pg_temp.check((select author_id from public.studio_board_items where title = 'Idea secreta') is null, 'la anónima no lleva autor');
select pg_temp.act_as('00000000-0000-0000-0000-00000000000c');
insert into public.studio_board_comments(item_id, member_id, body) select id, '10000000-0000-0000-0000-00000000000c', '¡Me apunto!' from public.studio_board_items where title = 'Fiesta en barco';
do $$ begin
  insert into public.studio_board_comments(item_id, member_id, body) select id, '10000000-0000-0000-0000-00000000000b', 'Suplanto' from public.studio_board_items where title = 'Fiesta en barco';
  raise exception 'FALLO: comentó en nombre de otro';
exception when others then if sqlerrm like 'FALLO%' then raise; end if; end $$;
do $$ begin
  insert into public.studio_board_comments(item_id, member_id, body) select id, null, 'Me hago pasar por el agente' from public.studio_board_items where title = 'Fiesta en barco';
  raise exception 'FALLO: un miembro escribió como el agente';
exception when others then if sqlerrm like 'FALLO%' then raise; end if; end $$;
reset role;
select pg_temp.act_as('00000000-0000-0000-0000-00000000000f');
select pg_temp.check((select count(*) from public.studio_board_comments) = 0, 'el VIP no ve los hilos');
reset role;

-- Reuniones con cita (D067): proponer, votar, fijar, estar en el estudio o en casa, opinar en directo.
select pg_temp.act_as('00000000-0000-0000-0000-00000000000c');
create temp table cita as select public.studio_meeting_propose('Reunión de enero', 'Fiesta y sello', 'Estudio', 'mixta',
  array[now() + interval '3 days', now() + interval '4 days', now() + interval '4 days']) as id;
reset role;
grant select on cita to authenticated;
select pg_temp.check((select status from public.studio_meetings where id = (select id from cita)) = 'propuesta', 'con varias fechas queda en votación');
select pg_temp.check((select count(*) from public.studio_meeting_options where meeting_id = (select id from cita)) = 2, 'las fechas repetidas cuentan una vez');
select pg_temp.check((select count(*) from public.studio_meeting_votes where meeting_id = (select id from cita) and answer = 'si') = 2, 'quien propone vota sí a sus fechas');
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a');
select public.studio_meeting_vote((select id from public.studio_meeting_options where meeting_id = (select id from cita) order by starts_at limit 1), 'no');
select public.studio_meeting_vote((select id from public.studio_meeting_options where meeting_id = (select id from cita) order by starts_at limit 1), 'quizas');
do $$ begin
  perform public.studio_meeting_start((select id from cita));
  raise exception 'FALLO: empezó una reunión que aún se está votando';
exception when others then if sqlerrm like 'FALLO%' then raise; end if; end $$;
reset role;
select pg_temp.check((select count(*) from public.studio_meeting_votes where member_id = '10000000-0000-0000-0000-00000000000a') = 1, 'cambiar el voto no lo duplica');
select pg_temp.act_as('00000000-0000-0000-0000-00000000000f');
do $$ begin
  perform public.studio_meeting_vote((select id from public.studio_meeting_options limit 1), 'si');
  raise exception 'FALLO: el VIP votó una fecha';
exception when others then if sqlerrm like 'FALLO%' then raise; end if; end $$;
select pg_temp.check((select count(*) from public.studio_meeting_options) = 0, 'el VIP no ve las fechas');
reset role;
-- Solo quien la propuso o un admin fija la fecha (aquí, el admin fija la segunda).
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a');
select public.studio_meeting_fix((select id from cita), (select id from public.studio_meeting_options where meeting_id = (select id from cita) order by starts_at desc limit 1));
reset role;
select pg_temp.check((select status = 'preparada' and fixed_at is not null and scheduled_at > now() + interval '3 days 12 hours' from public.studio_meetings where id = (select id from cita)), 'fijada en la fecha elegida');
select pg_temp.check((select count(*) = 1 and bool_and(auto) and min(answer) = 'estudio' from public.studio_meeting_rsvps where meeting_id = (select id from cita) and member_id = '10000000-0000-0000-0000-00000000000c'), 'quien votó sí a la fecha fijada queda confirmado solo');
select pg_temp.check((select count(*) = 0 from public.studio_meeting_rsvps where meeting_id = (select id from cita) and member_id = '10000000-0000-0000-0000-00000000000a'), 'quien dijo «si hace falta» no queda confirmado');
select pg_temp.act_as('00000000-0000-0000-0000-00000000000c');
do $$ begin
  perform public.studio_meeting_join((select id from cita), 'casa');
  raise exception 'FALLO: entró a una reunión que no ha empezado';
exception when others then if sqlerrm like 'FALLO%' then raise; end if; end $$;
insert into public.studio_meeting_points(meeting_id, position, title) values ((select id from cita), 1, 'Fiesta');
select public.studio_meeting_start((select id from cita));
select public.studio_meeting_join((select id from cita), 'casa');
select public.studio_meeting_join((select id from cita), 'estudio', '10000000-0000-0000-0000-00000000000a');
do $$ begin
  perform public.studio_meeting_join((select id from cita), 'casa', '10000000-0000-0000-0000-00000000000a');
  raise exception 'FALLO: marcó a otro como «en casa»';
exception when others then if sqlerrm like 'FALLO%' then raise; end if; end $$;
insert into public.studio_meeting_live(meeting_id, member_id, kind) values ((select id from cita), '10000000-0000-0000-0000-00000000000c', 'mano');
do $$ begin
  insert into public.studio_meeting_live(meeting_id, member_id, kind, body) values ((select id from cita), '10000000-0000-0000-0000-00000000000a', 'comentario', 'Suplanto');
  raise exception 'FALLO: opinó en nombre de otro';
exception when others then if sqlerrm like 'FALLO%' then raise; end if; end $$;
reset role;
select pg_temp.check((select place from public.studio_meeting_presence where member_id = '10000000-0000-0000-0000-00000000000c') = 'casa', 'C está en casa');
select pg_temp.check((select place from public.studio_meeting_presence where member_id = '10000000-0000-0000-0000-00000000000a') = 'estudio', 'el admin está en el estudio');
select pg_temp.check((select attendees @> array['10000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-00000000000c']::uuid[] from public.studio_meetings where id = (select id from cita)), 'los dos constan en el acta');
select pg_temp.check((select started_by from public.studio_meetings where id = (select id from cita)) = '10000000-0000-0000-0000-00000000000c', 'consta quién la empezó');
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a');
update public.studio_meeting_live set resolved_at = now() where kind = 'mano';
reset role;
select pg_temp.check((select resolved_at is not null from public.studio_meeting_live where kind = 'mano'), 'se puede bajar una mano');
select pg_temp.act_as('00000000-0000-0000-0000-00000000000c');
create temp table cita2 as select public.studio_meeting_propose('Fecha única', '', 'Estudio', 'online', array[now() + interval '2 days']) as id;
reset role;
select pg_temp.check((select status = 'preparada' and place is null from public.studio_meetings where id = (select id from cita2)), 'con una sola fecha queda fijada (y online sin lugar)');

-- Confirmar asistencia (D070).
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a');
select public.studio_meeting_rsvp((select id from cita2), 'casa');
select public.studio_meeting_rsvp((select id from cita2), 'no');
do $$ begin
  perform public.studio_meeting_rsvp((select id from cita2), 'estudio');
  raise exception 'FALLO: confirmó estudio en una reunión solo online';
exception when others then if sqlerrm like 'FALLO%' then raise; end if; end $$;
do $$ begin
  perform public.studio_meeting_rsvp((select id from cita), 'casa');
  raise exception 'FALLO: confirmó una reunión que ya está en marcha';
exception when others then if sqlerrm like 'FALLO%' then raise; end if; end $$;
reset role;
select pg_temp.check((select count(*) = 1 and min(answer) = 'no' from public.studio_meeting_rsvps where member_id = '10000000-0000-0000-0000-00000000000a'), 'cambiar la respuesta no la duplica');
select pg_temp.act_as('00000000-0000-0000-0000-00000000000f');
do $$ begin
  perform public.studio_meeting_rsvp((select id from cita2), 'casa');
  raise exception 'FALLO: el VIP confirmó asistencia';
exception when others then if sqlerrm like 'FALLO%' then raise; end if; end $$;
select pg_temp.check((select count(*) from public.studio_meeting_rsvps) = 0, 'el VIP no ve las asistencias');
reset role;

-- Citados (D071): todos (null) o una lista limpia que siempre incluye a quien convoca.
select pg_temp.act_as('00000000-0000-0000-0000-00000000000c');
create temp table cita3 as select public.studio_meeting_propose('Solo sello', '', 'Estudio', 'mixta', array[now() + interval '5 days'],
  array['10000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-00000000000f']::uuid[]) as id;
reset role;
grant select on cita3 to authenticated;
select pg_temp.check((select invitees = array['10000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-00000000000c']::uuid[] from public.studio_meetings where id = (select id from cita3)), 'citados sin repetidos, sin VIP y con quien convoca');
select pg_temp.check((select invitees is null from public.studio_meetings where id = (select id from cita2)), 'sin lista se cita a todos');
select pg_temp.act_as('00000000-0000-0000-0000-00000000000b');
do $$ begin
  perform public.studio_meeting_set_invitees((select id from cita3), null);
  raise exception 'FALLO: cambió los citados sin ser quien convoca';
exception when others then if sqlerrm like 'FALLO%' then raise; end if; end $$;
reset role;
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a');
select public.studio_meeting_set_invitees((select id from cita3), null);
reset role;
select pg_temp.check((select invitees is null from public.studio_meetings where id = (select id from cita3)), 'el admin cita a todos');

-- Visto (D074): cada uno apunta solo lo suyo y solo cosas que existen.
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a');
select public.studio_mark_seen('reunion_votar', array[(select id from cita3), gen_random_uuid()]);
select public.studio_mark_seen('reunion_votar', array[(select id from cita3)]);
do $$ begin
  perform public.studio_mark_seen('otra_cosa', array[gen_random_uuid()]);
  raise exception 'FALLO: aceptó un tipo de visto desconocido';
exception when others then if sqlerrm like 'FALLO%' then raise; end if; end $$;
do $$ begin
  insert into public.studio_seen(member_id, kind, ref_id) values ('10000000-0000-0000-0000-00000000000c', 'comunicado', gen_random_uuid());
  raise exception 'FALLO: apuntó un visto a mano en nombre de otro';
exception when others then if sqlerrm like 'FALLO%' then raise; end if; end $$;
reset role;
select pg_temp.check((select count(*) = 1 and min(times) = 1 from public.studio_seen where member_id = '10000000-0000-0000-0000-00000000000a'), 'un visto por cosa que existe, sin contar dos veces en el mismo minuto');
select pg_temp.act_as('00000000-0000-0000-0000-00000000000f');
select pg_temp.check((select count(*) from public.studio_seen) = 0, 'el VIP no ve quién ha visto qué');
reset role;

-- Preferencias de avisos: cada uno las suyas.
select pg_temp.act_as('00000000-0000-0000-0000-00000000000c');
insert into public.studio_notify_prefs(member_id, prefs) values ('10000000-0000-0000-0000-00000000000c', '{"material": true}');
update public.studio_notify_prefs set prefs = '{"material": false}' where member_id = '10000000-0000-0000-0000-00000000000c';
do $$ begin
  insert into public.studio_notify_prefs(member_id, prefs) values ('10000000-0000-0000-0000-00000000000a', '{}');
  raise exception 'FALLO: cambió los avisos de otro';
exception when others then if sqlerrm like 'FALLO%' then raise; end if; end $$;
reset role;
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a');
select pg_temp.check((select count(*) from public.studio_notify_prefs) = 0, 'nadie ve los avisos de otro');
reset role;

-- Escuchar la reunión (D076): solo la función escribe; el colectivo lee; el VIP no.
insert into public.studio_meeting_transcripts(meeting_id, member_id, seq, body) values ((select id from cita), '10000000-0000-0000-0000-00000000000a', 1, 'Hablamos del bolo del sábado');
select pg_temp.act_as('00000000-0000-0000-0000-00000000000c');
select pg_temp.check((select count(*) = 1 from public.studio_meeting_transcripts), 'el colectivo lee lo escuchado');
do $$ begin
  insert into public.studio_meeting_transcripts(meeting_id, member_id, seq, body) values ((select id from cita), '10000000-0000-0000-0000-00000000000c', 2, 'Me lo invento');
  raise exception 'FALLO: escribió una transcripción a mano';
exception when others then if sqlerrm like 'FALLO%' then raise; end if; end $$;
do $$ begin
  update public.studio_meetings set ai_minutes = 'Acta falsa' where id = (select id from cita);
  raise exception 'FALLO: cambió el acta del agente a mano';
exception when others then if sqlerrm like 'FALLO%' then raise; end if; end $$;
reset role;
select pg_temp.act_as('00000000-0000-0000-0000-00000000000f');
select pg_temp.check((select count(*) = 0 from public.studio_meeting_transcripts), 'el VIP no lee lo escuchado');
reset role;

-- Textos largos (D080): una nota de 20 000 caracteres cabe.
select pg_temp.act_as('00000000-0000-0000-0000-00000000000c');
insert into public.studio_notes(member_id, body, visibility) values ('10000000-0000-0000-0000-00000000000c', repeat('a', 20000), 'publica');
select pg_temp.check((select count(*) = 1 from public.studio_notes where char_length(body) = 20000), 'una nota larga se guarda entera');
reset role;

-- Calendario (D081): el colectivo no puede tocar los datos de la sincronización.
select pg_temp.act_as('00000000-0000-0000-0000-00000000000c');
do $$ begin
  update public.studio_releases set gcal_event_id = 'falso' where true;
  if found then raise exception 'FALLO: cambió el evento de Google a mano'; end if;
exception when others then if sqlerrm like 'FALLO%' then raise; end if; end $$;
reset role;

-- Correo de Google (D082): cada uno pone el suyo; nadie ve el de otro salvo el administrador.
select pg_temp.act_as('00000000-0000-0000-0000-00000000000c');
select public.studio_set_google_email('C.Prueba@Gmail.com');
select pg_temp.check((select email = 'c.prueba@gmail.com' from public.studio_google_accounts), 'guarda su correo en minúsculas');
do $$ begin
  perform public.studio_set_google_email('no es un correo');
  raise exception 'FALLO: aceptó un correo mal escrito';
exception when others then if sqlerrm like 'FALLO%' then raise; end if; end $$;
do $$ begin
  insert into public.studio_google_accounts(member_id, email) values ('10000000-0000-0000-0000-00000000000b', 'otro@gmail.com');
  raise exception 'FALLO: escribió el correo de otro';
exception when others then if sqlerrm like 'FALLO%' then raise; end if; end $$;
reset role;
select pg_temp.act_as('00000000-0000-0000-0000-00000000000b');
select pg_temp.check((select count(*) = 0 from public.studio_google_accounts), 'no ve el correo de otro miembro');
reset role;

-- Tareas del colectivo (D086): el colectivo las ve y las cambia; el VIP no; nadie firma por otro.
create temp table tarea(id uuid);
grant all on tarea to authenticated;
select pg_temp.act_as('00000000-0000-0000-0000-00000000000c');
with t as (insert into public.studio_shared_tasks(title, owner_member_id, due_on, created_by)
  values ('Reservar la sala', '10000000-0000-0000-0000-00000000000b', current_date + 3, '10000000-0000-0000-0000-00000000000c') returning id)
insert into tarea select id from t;
do $$ begin
  insert into public.studio_shared_tasks(title, created_by) values ('En nombre de otro', '10000000-0000-0000-0000-00000000000b');
  raise exception 'FALLO: creó una tarea en nombre de otro';
exception when others then if sqlerrm like 'FALLO%' then raise; end if; end $$;
do $$ begin
  insert into public.studio_shared_tasks(title, owner_member_id, created_by) values ('Para un VIP', '10000000-0000-0000-0000-00000000000f', '10000000-0000-0000-0000-00000000000c');
  raise exception 'FALLO: encargó una tarea a un VIP';
exception when others then if sqlerrm like 'FALLO%' then raise; end if; end $$;
do $$ begin
  insert into public.studio_shared_tasks(title, source, created_by) values ('Falsa del acta', 'acta', '10000000-0000-0000-0000-00000000000c');
  raise exception 'FALLO: hizo pasar una tarea por una del acta';
exception when others then if sqlerrm like 'FALLO%' then raise; end if; end $$;
reset role;
select pg_temp.act_as('00000000-0000-0000-0000-00000000000b');
update public.studio_shared_tasks set done_at = '2020-01-01' where id = (select id from tarea);
select pg_temp.check((select done_by = '10000000-0000-0000-0000-00000000000b' and done_at > now() - interval '1 hour' and touched from public.studio_shared_tasks where id = (select id from tarea)), 'al terminarla queda quién y cuándo de verdad');
update public.studio_shared_tasks set done_at = null where id = (select id from tarea);
select pg_temp.check((select done_by is null and done_at is null from public.studio_shared_tasks where id = (select id from tarea)), 'se puede volver a abrir');
reset role;
select pg_temp.act_as('00000000-0000-0000-0000-00000000000f');
select pg_temp.check((select count(*) = 0 from public.studio_shared_tasks), 'el VIP no ve las tareas');
do $$ begin
  insert into public.studio_shared_tasks(title, created_by) values ('Soy VIP', '10000000-0000-0000-0000-00000000000f');
  raise exception 'FALLO: el VIP creó una tarea';
exception when others then if sqlerrm like 'FALLO%' then raise; end if; end $$;
reset role;
-- Un tercero no la borra; su responsable sí.
insert into public.studio_shared_tasks(title, owner_member_id, created_by) values ('De la admin para B', '10000000-0000-0000-0000-00000000000b', '10000000-0000-0000-0000-00000000000a');
select pg_temp.act_as('00000000-0000-0000-0000-00000000000c');
delete from public.studio_shared_tasks where title = 'De la admin para B';
reset role;
select pg_temp.check((select count(*) = 1 from public.studio_shared_tasks where title = 'De la admin para B'), 'un tercero no borra la tarea');
select pg_temp.act_as('00000000-0000-0000-0000-00000000000b');
delete from public.studio_shared_tasks where title = 'De la admin para B';
reset role;
select pg_temp.check((select count(*) = 0 from public.studio_shared_tasks where title = 'De la admin para B'), 'su responsable sí la borra');
-- Un acuerdo de reunión crea la tarea y, al quitarlo, se va con él.
create temp table acuerdo(meeting uuid, id uuid);
grant all on acuerdo to authenticated;
insert into acuerdo(meeting) select id from public.studio_meetings where status <> 'cerrada' limit 1;
select pg_temp.check((select count(*) = 1 from acuerdo), 'hay una reunión abierta para la prueba');
select pg_temp.act_as('00000000-0000-0000-0000-00000000000c');
update acuerdo set id = public.studio_meeting_add_action(meeting, null, 'Llamar al técnico', '10000000-0000-0000-0000-00000000000b', null);
select pg_temp.check((select count(*) = 1 from public.studio_shared_tasks where title = 'Llamar al técnico' and source = 'acuerdo' and meeting_id = (select meeting from acuerdo)), 'el acuerdo crea la tarea');
select public.studio_meeting_remove_action((select id from acuerdo));
select pg_temp.check((select count(*) = 0 from public.studio_shared_tasks where title = 'Llamar al técnico'), 'quitar el acuerdo quita la tarea');
-- Portada: solo imágenes pequeñas.
do $$ begin
  insert into public.studio_releases(title, artist, cover_data, created_by) values ('Mala', 'X', 'javascript:alert(1)', '10000000-0000-0000-0000-00000000000c');
  raise exception 'FALLO: aceptó una portada que no es imagen';
exception when others then if sqlerrm like 'FALLO%' then raise; end if; end $$;
insert into public.studio_releases(title, artist, cover_data, created_by) values ('Con portada', 'X', 'data:image/jpeg;base64,AAAA', '10000000-0000-0000-0000-00000000000c');
reset role;

-- Foto del material (D087): solo imágenes pequeñas, y la cambia quien lo dio de alta, su dueño o un admin.
select pg_temp.act_as('00000000-0000-0000-0000-00000000000c');
insert into public.studio_items(name, photo_data, created_by) values ('Con foto', 'data:image/jpeg;base64,AAAA', '10000000-0000-0000-0000-00000000000c');
insert into public.studio_items(name, created_by) values ('Sin foto', '10000000-0000-0000-0000-00000000000c');
select pg_temp.check((select has_photo from public.studio_items where name = 'Con foto') and not (select has_photo from public.studio_items where name = 'Sin foto'), 'la lista sabe qué tiene foto');
do $$ begin
  insert into public.studio_items(name, photo_data, created_by) values ('Mala', 'javascript:alert(1)', '10000000-0000-0000-0000-00000000000c');
  raise exception 'FALLO: aceptó una foto que no es imagen';
exception when others then if sqlerrm like 'FALLO%' then raise; end if; end $$;
do $$ begin
  insert into public.studio_items(name, photo_data, created_by) values ('Grande', 'data:image/jpeg;base64,' || repeat('A', 60000), '10000000-0000-0000-0000-00000000000c');
  raise exception 'FALLO: aceptó una foto demasiado grande';
exception when others then if sqlerrm like 'FALLO%' then raise; end if; end $$;
reset role;
select pg_temp.act_as('00000000-0000-0000-0000-00000000000b');
update public.studio_items set photo_data = null where name = 'Con foto';
reset role;
select pg_temp.check((select has_photo from public.studio_items where name = 'Con foto'), 'un tercero no quita la foto');
-- Fecha para decidir y paso a tarea (D088).
create temp table idea(id uuid);
grant all on idea to authenticated;
with i as (insert into public.studio_board_items(title) values ('Idea con fecha') returning id) insert into idea select id from i;
select pg_temp.act_as('00000000-0000-0000-0000-00000000000b');
update public.studio_board_items set decide_by = current_date + 7 where id = (select id from idea);
select pg_temp.check((select decide_by = current_date + 7 from public.studio_board_items where id = (select id from idea)), 'un miembro pone la fecha para decidir');
-- Foto en una idea (D091): la pone cualquiera del colectivo; solo imágenes pequeñas.
update public.studio_board_items set photo_data = 'data:image/jpeg;base64,AAAA' where id = (select id from idea);
select pg_temp.check((select has_photo from public.studio_board_items where id = (select id from idea)), 'un miembro pone la foto de una idea');
do $$ begin
  update public.studio_board_items set photo_data = 'javascript:alert(1)' where id = (select id from idea);
  raise exception 'FALLO: aceptó en una idea una foto que no es imagen';
exception when others then if sqlerrm like 'FALLO%' then raise; end if; end $$;
do $$ begin
  insert into public.studio_shared_tasks(title, board_item_id, created_by) values ('Falsa de una idea', (select id from idea), '10000000-0000-0000-0000-00000000000b');
  raise exception 'FALLO: colgó una tarea de una idea sin aceptarla';
exception when others then if sqlerrm like 'FALLO%' then raise; end if; end $$;
select public.studio_accept_idea((select id from idea), 'Pedir presupuesto', '10000000-0000-0000-0000-00000000000c', null);
select pg_temp.check((select board_column = 'aceptadas' from public.studio_board_items where id = (select id from idea)), 'la idea queda aceptada');
select pg_temp.check((select count(*) = 1 from public.studio_shared_tasks where board_item_id = (select id from idea) and source = 'idea' and created_by = '10000000-0000-0000-0000-00000000000b'), 'aceptarla crea la tarea');
do $$ begin
  perform public.studio_accept_idea((select id from idea), 'Otra vez', null, null);
  raise exception 'FALLO: la misma idea creó dos tareas';
exception when others then if sqlerrm like 'FALLO%' then raise; end if; end $$;
reset role;
select pg_temp.act_as('00000000-0000-0000-0000-00000000000f');
do $$ begin
  perform public.studio_accept_idea((select id from idea), 'Soy VIP', null, null);
  raise exception 'FALLO: el VIP aceptó una idea';
exception when others then if sqlerrm like 'FALLO%' then raise; end if; end $$;
reset role;

rollback;
\echo 'Permisos OK'
