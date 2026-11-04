-- =============================================================================
-- 0015 · Storage: respaldo JPEG para navegadores sin codificador WebP
-- docs/database/storage.md (v1.1), ADR-030
--
-- Safari (y todo navegador en iOS) no codifica WebP desde <canvas>: devuelve
-- PNG. En esos navegadores la app genera las mismas variantes en JPEG.
-- Ambas variantes de una imagen comparten formato: {uuid}-1600.{ext} y
-- {uuid}-800.{ext}, con ext = webp | jpg.
-- =============================================================================

update storage.buckets
set allowed_mime_types = array['image/webp', 'image/jpeg']
where id = 'event-media';

create or replace function private.is_event_media_filename(p_name text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce(
    p_name ~ '^org/[0-9a-f-]{36}/event/[0-9a-f-]{36}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}-(1600|800)\.(webp|jpg)$',
    false
  );
$$;

-- Mismas reglas que en 0003, aceptando .webp o .jpg (igual en ambas variantes).
create or replace function private.enforce_media_limits()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_org_id uuid;
  v_prefix text;
  v_total bigint;
  v_gallery integer;
begin
  select e.organization_id into v_org_id from public.events e where e.id = new.event_id;
  v_prefix := format('org/%s/event/%s/%s', v_org_id, new.event_id, new.id);
  if not (
    (new.path_large = v_prefix || '-1600.webp' and new.path_small = v_prefix || '-800.webp')
    or (new.path_large = v_prefix || '-1600.jpg' and new.path_small = v_prefix || '-800.jpg')
  ) then
    raise exception 'INVALID_MEDIA_PATH' using errcode = 'P0001';
  end if;

  select coalesce(sum(m.bytes), 0) into v_total
  from public.event_media m
  where m.event_id = new.event_id and m.id <> new.id;
  if v_total + new.bytes > 62914560 then
    raise exception 'MEDIA_QUOTA_EXCEEDED' using errcode = 'P0001';
  end if;

  if new.gallery_position is not null then
    select count(*) into v_gallery
    from public.event_media m
    where m.event_id = new.event_id and m.id <> new.id and m.gallery_position is not null;
    if v_gallery >= 20 then
      raise exception 'GALLERY_LIMIT_EXCEEDED' using errcode = 'P0001';
    end if;
  end if;
  return new;
end;
$$;
