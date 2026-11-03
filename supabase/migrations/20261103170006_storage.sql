-- =============================================================================
-- 0006 · Storage: bucket event-media y políticas
-- docs/database/storage.md
-- =============================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('event-media', 'event-media', true, 5242880, array['image/webp', 'image/jpeg', 'image/png'])
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

-- Ruta válida: org/{organization_id}/event/{event_id}/{archivo}, evento de esa
-- organización y editable por el usuario actual.
create function private.can_write_event_media_path(p_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (storage.foldername(p_name))[1] = 'org'
    and (storage.foldername(p_name))[3] = 'event'
    and array_length(storage.foldername(p_name), 1) = 4
    and exists (
      select 1
      from public.events e
      where e.id::text = (storage.foldername(p_name))[4]
        and e.organization_id::text = (storage.foldername(p_name))[2]
        and private.can_edit_event(e.id)
    ),
    false
  );
$$;

create function private.can_read_event_media_path(p_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (storage.foldername(p_name))[1] = 'org'
    and (storage.foldername(p_name))[3] = 'event'
    and exists (
      select 1
      from public.events e
      where e.id::text = (storage.foldername(p_name))[4]
        and e.organization_id::text = (storage.foldername(p_name))[2]
        and private.can_read_event(e.id)
    ),
    false
  );
$$;

revoke execute on function private.can_write_event_media_path(text) from public, anon;
revoke execute on function private.can_read_event_media_path(text) from public, anon;
grant execute on function private.can_write_event_media_path(text) to authenticated;
grant execute on function private.can_read_event_media_path(text) to authenticated;

-- Lectura vía API (listar/descargar) para verificar subidas. La visualización
-- pública usa la URL pública del bucket y no pasa por estas políticas.
create policy event_media_objects_select on storage.objects for select to authenticated
  using (bucket_id = 'event-media' and private.can_read_event_media_path(name));

create policy event_media_objects_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'event-media' and private.can_write_event_media_path(name));

-- Sin política de UPDATE: los archivos son inmutables.

create policy event_media_objects_delete on storage.objects for delete to authenticated
  using (bucket_id = 'event-media' and private.can_write_event_media_path(name));
