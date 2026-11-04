-- =============================================================================
-- 0014 · Storage: endurecimiento del bucket event-media y limpieza de huérfanos
-- docs/database/storage.md (v1.1)
--
-- - El bucket acepta solo WebP de hasta 2 MB (la app convierte en el navegador).
-- - Subidas solo con el nombre {uuid}-1600.webp / {uuid}-800.webp, en la ruta
--   de un evento editable y con un máximo de 100 archivos por evento (los
--   archivos subidos sin registrar no pueden saturar el plan gratuito).
-- - list_orphan_media: solo service_role, para el script de mantenimiento.
-- =============================================================================

update storage.buckets
set public = true,
    file_size_limit = 2097152,
    allowed_mime_types = array['image/webp']
where id = 'event-media';

-- Nombre de archivo permitido: {uuid}-(1600|800).webp (minúsculas, sin rutas extra).
create function private.is_event_media_filename(p_name text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce(
    p_name ~ '^org/[0-9a-f-]{36}/event/[0-9a-f-]{36}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}-(1600|800)\.webp$',
    false
  );
$$;

-- Subida: nombre válido + evento editable de esa organización + tope de archivos.
create function private.can_upload_event_media(p_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_event_media_filename(p_name)
    and private.can_write_event_media_path(p_name)
    and (
      select count(*)
      from storage.objects o
      where o.bucket_id = 'event-media'
        and o.name like (array_to_string(storage.foldername(p_name), '/') || '/%')
    ) < 100;
$$;

revoke execute on function private.is_event_media_filename(text) from public, anon;
revoke execute on function private.can_upload_event_media(text) from public, anon;
grant execute on function private.is_event_media_filename(text) to authenticated;
grant execute on function private.can_upload_event_media(text) to authenticated;

drop policy event_media_objects_insert on storage.objects;
create policy event_media_objects_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'event-media' and private.can_upload_event_media(name));

-- -----------------------------------------------------------------------------
-- Huérfanos: archivos con más de p_min_age que no están registrados en
-- event_media ni los usa la versión publicada de su evento. Incluye archivos de
-- eventos que ya no existen. Los eventos con eliminación lógica se conservan
-- (los purga el proceso de S-09).
-- -----------------------------------------------------------------------------
create function public.list_orphan_media(p_min_age interval default interval '24 hours')
returns table (name text, created_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select o.name, o.created_at
  from storage.objects o
  left join public.events e
    on e.id::text = (storage.foldername(o.name))[4]
   and e.organization_id::text = (storage.foldername(o.name))[2]
  where o.bucket_id = 'event-media'
    and o.created_at < now() - greatest(p_min_age, interval '1 hour')
    and (e.id is null or e.deleted_at is null)
    and not exists (
      select 1 from public.event_media m
      where m.path_large = o.name or m.path_small = o.name
    )
    and not exists (
      select 1 from public.event_publications p
      where p.event_id = e.id
        and position(o.name in p.payload::text) > 0
    )
  order by o.created_at;
$$;

revoke execute on function public.list_orphan_media(interval) from public, anon, authenticated;
grant execute on function public.list_orphan_media(interval) to service_role;
