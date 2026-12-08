-- Foto de la carta de bienvenida, guardada en la propia fila (pequeña, ya reducida)
-- para que herede exactamente los permisos de la carta: solo su destinatario y el admin.
alter table public.studio_welcome_letters
  add column if not exists photo_data text
  check (photo_data is null or (photo_data like 'data:image/%' and char_length(photo_data) <= 600000));
