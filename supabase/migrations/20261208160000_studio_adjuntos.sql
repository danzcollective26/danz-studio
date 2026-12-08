-- DANZ Studio · adjuntos de notas (audios de WhatsApp, fotos, vídeos cortos).
-- Ruta en el almacenamiento: <id del miembro>/<id de la nota>/<archivo>.
-- Quien puede leer la nota puede leer sus adjuntos; solo el autor sube.

alter table public.studio_notes
  add column if not exists attachments jsonb not null default '[]'::jsonb
  check (jsonb_typeof(attachments) = 'array' and octet_length(attachments::text) < 4000);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('studio-adjuntos', 'studio-adjuntos', false, 26214400, array['audio/*', 'image/*', 'video/*'])
on conflict (id) do nothing;

create or replace function public.studio_can_read_attachment(p_name text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.studio_notes n
    where n.id::text = split_part(p_name, '/', 2)
      and n.member_id::text = split_part(p_name, '/', 1)
      and (
        n.member_id = public.studio_current_member()
        or (n.visibility = 'publica' and public.studio_current_role() in ('admin', 'member'))
      )
  )
$$;

create or replace function public.studio_can_upload_attachment(p_name text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.studio_notes n
    where n.id::text = split_part(p_name, '/', 2)
      and n.member_id::text = split_part(p_name, '/', 1)
      and n.member_id = public.studio_current_member()
  )
$$;

revoke all on function public.studio_can_read_attachment(text), public.studio_can_upload_attachment(text) from public, anon;
grant execute on function public.studio_can_read_attachment(text), public.studio_can_upload_attachment(text) to authenticated;

create policy studio_adjuntos_read on storage.objects for select to authenticated
  using (bucket_id = 'studio-adjuntos' and public.studio_can_read_attachment(name));
create policy studio_adjuntos_upload on storage.objects for insert to authenticated
  with check (bucket_id = 'studio-adjuntos' and public.studio_can_upload_attachment(name));
create policy studio_adjuntos_delete on storage.objects for delete to authenticated
  using (bucket_id = 'studio-adjuntos' and public.studio_can_upload_attachment(name));
