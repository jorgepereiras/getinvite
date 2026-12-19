-- =============================================================================
-- 0021 · Imágenes por sección (MP+1)
-- docs/roadmap/mvp-plus.md, docs/database/storage.md, ADR-035
--
-- Relaciona fotos de event_media con una sección y un espacio ("slot"):
--   background: fondo de la sección · photos: fotos junto al contenido.
-- La portada (events.cover_media_id) y la galería (gallery_position) no cambian.
-- Qué secciones admiten fotos y cuántas lo define cada plantilla (código) y lo
-- valida el servidor; aquí se garantiza pertenencia, orden y un tope absoluto.
-- =============================================================================

-- Claves compuestas: la foto y la sección deben ser del MISMO evento.
alter table public.event_sections add constraint event_sections_id_event_unique unique (id, event_id);
alter table public.event_media add constraint event_media_id_event_unique unique (id, event_id);

create table public.event_section_media (
  section_id uuid not null,
  event_id uuid not null,
  media_id uuid not null,
  slot text not null check (slot in ('background', 'photos')),
  position smallint not null check (position between 0 and 9),
  created_at timestamptz not null default now(),
  primary key (section_id, slot, position),
  constraint event_section_media_unique unique (section_id, slot, media_id),
  constraint event_section_media_section_fkey foreign key (section_id, event_id)
    references public.event_sections (id, event_id) on delete cascade,
  constraint event_section_media_media_fkey foreign key (media_id, event_id)
    references public.event_media (id, event_id) on delete cascade
);
create index event_section_media_event_idx on public.event_section_media (event_id);
create index event_section_media_media_idx on public.event_section_media (media_id, event_id);

alter table public.event_section_media enable row level security;
revoke all on public.event_section_media from anon, authenticated;
grant select on public.event_section_media to authenticated;
grant all on public.event_section_media to service_role;

create policy event_section_media_select on public.event_section_media for select to authenticated
  using (private.can_read_event(event_id));
-- Sin políticas de escritura: solo mediante set_section_media.

create trigger event_section_media_platform_audit
  after insert or update or delete on public.event_section_media
  for each row execute function private.audit_platform_write();

-- Reemplaza, en una transacción, la lista completa de un espacio (orden = posición).
create function public.set_section_media(p_section_id uuid, p_slot text, p_media_ids uuid[])
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_event_id uuid;
begin
  select s.event_id into v_event_id from public.event_sections s where s.id = p_section_id;
  if v_event_id is null or not private.can_edit_event(v_event_id) then
    raise exception 'NOT_FOUND' using errcode = 'P0001';
  end if;
  if p_slot is null or p_slot not in ('background', 'photos')
     or p_media_ids is null or cardinality(p_media_ids) > 10
     or cardinality(p_media_ids) <> (select count(distinct m) from unnest(p_media_ids) m) then
    raise exception 'INVALID_PAYLOAD' using errcode = 'P0001';
  end if;
  if exists (
    select 1 from unnest(p_media_ids) m
    where not exists (select 1 from public.event_media em where em.id = m and em.event_id = v_event_id)
  ) then
    raise exception 'NOT_FOUND' using errcode = 'P0001';
  end if;

  -- Serializa dos guardados simultáneos de la misma sección.
  perform 1 from public.event_sections s where s.id = p_section_id for update;
  delete from public.event_section_media sm where sm.section_id = p_section_id and sm.slot = p_slot;
  insert into public.event_section_media (section_id, event_id, media_id, slot, position)
  select p_section_id, v_event_id, m.id, p_slot, (m.ord - 1)::smallint
  from unnest(p_media_ids) with ordinality as m(id, ord);
end;
$$;
revoke execute on function public.set_section_media(uuid, text, uuid[]) from public, anon;
grant execute on function public.set_section_media(uuid, text, uuid[]) to authenticated;

-- Fotos de una sección: {"media": {"photos": [...], "background": [...]}}, o {} si no tiene.
create function private.section_media_payload(p_section_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select case when count(*) = 0 then '{}'::jsonb
              else jsonb_build_object('media', jsonb_object_agg(t.slot, t.items)) end
  from (
    select sm.slot,
           jsonb_agg(jsonb_build_object('pathLarge', m.path_large, 'pathSmall', m.path_small,
                                        'width', m.width, 'height', m.height, 'alt', m.alt_text)
                     order by sm.position) as items
    from public.event_section_media sm
    join public.event_media m on m.id = sm.media_id
    where sm.section_id = p_section_id
    group by sm.slot
  ) t;
$$;
revoke execute on function private.section_media_payload(uuid) from public, anon, authenticated;

-- Constructor del JSON (0012): cada sección agrega "media" SOLO si tiene fotos.
-- Sin esa condición, todos los eventos publicados mostrarían "cambios sin publicar".
create or replace function private.invitation_payload(p_event_id uuid, p_only_visible boolean)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'schemaVersion', 1,
    'event', jsonb_build_object(
      'type', e.type,
      'slug', e.slug,
      'status', e.status,
      'timezone', e.timezone,
      'startsAt', e.starts_at,
      'startsAtLocal', e.starts_at_local,
      'rsvpDeadline', e.rsvp_deadline,
      'rsvpDeadlineLocal', e.rsvp_deadline_local,
      'templateId', e.template_id,
      'theme', e.theme
    ),
    'sections', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', s.id,
        'type', s.type,
        'sortOrder', s.sort_order,
        'isVisible', s.is_visible,
        'schemaVersion', s.schema_version,
        'config', s.content
      ) || private.section_media_payload(s.id) order by s.sort_order)
      from public.event_sections s
      where s.event_id = e.id and (s.is_visible or not p_only_visible)
    ), '[]'::jsonb),
    'locations', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', l.id, 'name', l.name, 'address', l.address,
        'mapsUrl', l.maps_url, 'wazeUrl', l.waze_url, 'directions', l.directions
      ) order by l.sort_order, l.created_at)
      from public.event_locations l where l.event_id = e.id
    ), '[]'::jsonb),
    'schedule', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', i.id, 'startsAtLocal', i.starts_at_local, 'title', i.title,
        'description', i.description, 'locationId', i.location_id
      ) order by i.starts_at_local, i.sort_order)
      from public.event_schedule_items i where i.event_id = e.id
    ), '[]'::jsonb),
    'giftRegistries', coalesce((
      select jsonb_agg(jsonb_build_object('id', g.id, 'name', g.name, 'url', g.url)
                       order by g.sort_order, g.created_at)
      from public.gift_registries g where g.event_id = e.id
    ), '[]'::jsonb),
    'media', jsonb_build_object(
      'cover', (
        select jsonb_build_object('pathLarge', m.path_large, 'pathSmall', m.path_small,
                                  'width', m.width, 'height', m.height, 'alt', m.alt_text)
        from public.event_media m where m.id = e.cover_media_id
      ),
      'gallery', coalesce((
        select jsonb_agg(jsonb_build_object('pathLarge', m.path_large, 'pathSmall', m.path_small,
                                            'width', m.width, 'height', m.height, 'alt', m.alt_text)
                         order by m.gallery_position)
        from public.event_media m
        where m.event_id = e.id and m.gallery_position is not null
      ), '[]'::jsonb)
    ),
    'rsvp', jsonb_build_object(
      'openRsvpEnabled', e.open_rsvp_enabled,
      'maxAttendees', e.open_rsvp_max_attendees
    )
  )
  from public.events e
  where e.id = p_event_id;
$$;
