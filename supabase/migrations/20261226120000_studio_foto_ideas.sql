-- Foto en las ideas de la Mesa (D091): reducida en el móvil antes de subirla. La pone, cambia o quita
-- cualquiera del colectivo, y no se guarda quién: así una idea anónima sigue siendo anónima.
alter table public.studio_board_items add column if not exists photo_data text
  constraint studio_board_items_photo_check check (photo_data is null or (photo_data ~ '^data:image/(jpeg|png|webp);base64,' and char_length(photo_data) <= 60000));
-- La lista pregunta solo si hay foto; las fotos se piden aparte.
alter table public.studio_board_items add column if not exists has_photo boolean generated always as (photo_data is not null) stored;
grant update (photo_data) on public.studio_board_items to authenticated;
