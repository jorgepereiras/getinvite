-- =============================================================================
-- 0012 · Motor de invitaciones (ADR-028)
-- - event_sections: schema_version por sección; 13 secciones; hero primero y
--   footer último (ambos siempre visibles).
-- - private.invitation_payload: ÚNICO constructor del JSON de una invitación
--   (lista blanca de campos; nunca HTML, nunca datos privados).
-- - get_public_invitation(slug): lectura pública, solo service_role (ADR-005).
-- - get_invitation_preview(event_id): vista previa para miembros del evento.
-- =============================================================================

-- 1. Secciones -----------------------------------------------------------------
alter table public.event_sections
  add column schema_version smallint not null default 1 check (schema_version >= 1);

alter table public.event_sections drop constraint event_sections_cover_first;
alter table public.event_sections drop constraint event_sections_sort_order_check;
alter table public.event_sections
  add constraint event_sections_sort_order_check check (sort_order between 0 and 12),
  add constraint event_sections_hero_first check (type <> 'hero' or (is_visible and sort_order = 0)),
  add constraint event_sections_footer_last check (type <> 'footer' or (is_visible and sort_order = 12));

grant update (schema_version) on public.event_sections to authenticated;

-- Eventos existentes: agregar intro (oculta) y footer.
insert into public.event_sections (event_id, type, is_visible, sort_order)
select e.id, 'intro', false, 11 from public.events e
where not exists (select 1 from public.event_sections s where s.event_id = e.id and s.type = 'intro');
insert into public.event_sections (event_id, type, is_visible, sort_order)
select e.id, 'footer', true, 12 from public.events e
where not exists (select 1 from public.event_sections s where s.event_id = e.id and s.type = 'footer');

-- Nuevos eventos: 13 secciones con orden y visibilidad por defecto (UX invitation-themes §1).
create or replace function private.events_after_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.event_enablements (event_id) values (new.id);

  insert into public.event_sections (event_id, type, is_visible, sort_order) values
    (new.id, 'hero', true, 0),
    (new.id, 'intro', false, 1),
    (new.id, 'couple_or_host', true, 2),
    (new.id, 'event_details', true, 3),
    (new.id, 'countdown', true, 4),
    (new.id, 'story', false, 5),
    (new.id, 'schedule', true, 6),
    (new.id, 'location', true, 7),
    (new.id, 'dress_code', true, 8),
    (new.id, 'gallery', false, 9),
    (new.id, 'gift_registry', false, 10),
    (new.id, 'rsvp', true, 11),
    (new.id, 'footer', true, 12);
  return new;
end;
$$;

-- 2. Constructor único del JSON de invitación -----------------------------------
-- Devuelve SOLO campos de presentación. Excluye: nombre interno, descripción,
-- organización, datos bancarios, invitados, habilitación y referencias de pago.
create function private.invitation_payload(p_event_id uuid, p_only_visible boolean)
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
      ) order by s.sort_order)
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

revoke execute on function private.invitation_payload(uuid, boolean) from public, anon, authenticated;

-- 3. Lectura pública por slug (solo service_role, desde el servidor Next) ---------
-- Disponible: publicado + no eliminado + habilitación vigente.
-- Pausado: {"unavailable": "paused"} (RN-45). Cualquier otro caso: null.
create function public.get_public_invitation(p_slug text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_event record;
begin
  select e.id, e.status
    into v_event
  from public.events e
  join public.event_enablements en on en.event_id = e.id
  where e.slug = lower(p_slug)
    and e.deleted_at is null
    and e.status in ('published', 'paused')
    and en.is_enabled
    and (en.enabled_until is null or en.enabled_until > now());

  if not found then
    return null;
  end if;
  if v_event.status = 'paused' then
    return jsonb_build_object('unavailable', 'paused');
  end if;
  return private.invitation_payload(v_event.id, true);
end;
$$;

revoke execute on function public.get_public_invitation(text) from public, anon, authenticated;
grant execute on function public.get_public_invitation(text) to service_role;

-- 4. Vista previa para miembros (cualquier estado, incluso borrador) -------------
create function public.get_invitation_preview(p_event_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.can_read_event(p_event_id) then
    raise exception 'NOT_FOUND' using errcode = 'P0001';
  end if;
  return private.invitation_payload(p_event_id, true);
end;
$$;

revoke execute on function public.get_invitation_preview(uuid) from public, anon;
grant execute on function public.get_invitation_preview(uuid) to authenticated;
