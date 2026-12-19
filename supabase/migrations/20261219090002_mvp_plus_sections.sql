-- =============================================================================
-- 0023 · Secciones de MP+2 (docs/roadmap/mvp-plus.md, ADR-037)
--
-- 1. Orden: el cierre pasa de la posición 12 a la 99; las demás usan 1..98. Se
--    actualiza también en las instantáneas publicadas para que ningún evento
--    aparezca con "cambios sin publicar".
-- 2. Personas importantes y hospedaje: tablas propias con RLS.
-- 3. Lugares: tipo (ceremonia o recepción) y una foto.
-- 4. JSON de la invitación: lo nuevo se agrega SOLO si existe.
-- =============================================================================

-- 1. Secciones -----------------------------------------------------------------
alter table public.event_sections
  drop constraint event_sections_sort_order_check,
  drop constraint event_sections_footer_last;

update public.event_sections set sort_order = 99 where type = 'footer';

alter table public.event_sections
  add constraint event_sections_sort_order_check check (sort_order between 0 and 99),
  add constraint event_sections_footer_last check (type <> 'footer' or (is_visible and sort_order = 99));

update public.event_publications p
   set payload = jsonb_set(p.payload, '{sections}', (
     select jsonb_agg(case when s.value ->> 'type' = 'footer'
                           then jsonb_set(s.value, '{sortOrder}', '99'::jsonb)
                           else s.value end order by s.ord)
     from jsonb_array_elements(p.payload -> 'sections') with ordinality as s(value, ord)
   ))
 where p.payload @> '{"sections": [{"type": "footer"}]}'::jsonb;

-- Eventos existentes: las cinco secciones nuevas, ocultas y antes del cierre.
insert into public.event_sections (event_id, type, is_visible, sort_order)
select e.id, t.type::public.section_type, false, t.sort_order
from public.events e
cross join (values ('important_people', 12), ('quote', 13), ('video', 14), ('lodging', 15), ('social', 16)) as t(type, sort_order)
on conflict (event_id, type) do nothing;

-- Nuevos eventos: 18 secciones.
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
    (new.id, 'important_people', false, 3),
    (new.id, 'event_details', true, 4),
    (new.id, 'countdown', true, 5),
    (new.id, 'story', false, 6),
    (new.id, 'video', false, 7),
    (new.id, 'schedule', true, 8),
    (new.id, 'location', true, 9),
    (new.id, 'lodging', false, 10),
    (new.id, 'dress_code', true, 11),
    (new.id, 'gallery', false, 12),
    (new.id, 'quote', false, 13),
    (new.id, 'gift_registry', false, 14),
    (new.id, 'social', false, 15),
    (new.id, 'rsvp', true, 16),
    (new.id, 'footer', true, 99);
  return new;
end;
$$;

-- 2. Personas importantes y hospedaje --------------------------------------------
create table public.event_people (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  name text not null check (char_length(name) between 2 and 80),
  role text check (char_length(role) <= 60),
  phrase text check (char_length(phrase) <= 200),
  media_id uuid,
  -- Las nuevas van al final; set_people_order asigna 0..n-1.
  sort_order smallint not null default 100,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  updated_by uuid references auth.users (id) on delete set null,
  constraint event_people_media_fkey foreign key (media_id, event_id)
    references public.event_media (id, event_id) on delete set null (media_id)
);
create index event_people_event_idx on public.event_people (event_id, sort_order);
create index event_people_media_idx on public.event_people (media_id, event_id);
create trigger event_people_audit before update on public.event_people
  for each row execute function private.set_audit_fields();
create trigger event_people_max before insert on public.event_people
  for each row execute function private.enforce_max_rows('9');

create table public.event_lodgings (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  name text not null check (char_length(name) between 2 and 100),
  address text check (char_length(address) <= 300),
  -- Teléfono del hotel (dato público); los anfitriones no publican teléfonos (MP-03).
  phone text check (phone ~ '^[0-9+() .-]{7,30}$'),
  booking_url text check (char_length(booking_url) <= 500 and booking_url ~ '^https://'),
  discount_code text check (char_length(discount_code) <= 60),
  price_note text check (char_length(price_note) <= 80),
  distance_note text check (char_length(distance_note) <= 80),
  sort_order smallint not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  updated_by uuid references auth.users (id) on delete set null
);
create index event_lodgings_event_idx on public.event_lodgings (event_id, sort_order);
create trigger event_lodgings_audit before update on public.event_lodgings
  for each row execute function private.set_audit_fields();
create trigger event_lodgings_max before insert on public.event_lodgings
  for each row execute function private.enforce_max_rows('5');

alter table public.event_people enable row level security;
alter table public.event_lodgings enable row level security;
revoke all on public.event_people, public.event_lodgings from anon, authenticated;
grant all on public.event_people, public.event_lodgings to service_role;

grant select, delete on public.event_people, public.event_lodgings to authenticated;
grant insert (event_id, name, role, phrase, media_id) on public.event_people to authenticated;
grant update (name, role, phrase, media_id, sort_order) on public.event_people to authenticated;
grant insert (event_id, name, address, phone, booking_url, discount_code, price_note, distance_note)
  on public.event_lodgings to authenticated;
grant update (name, address, phone, booking_url, discount_code, price_note, distance_note)
  on public.event_lodgings to authenticated;

create policy event_people_select on public.event_people for select to authenticated
  using (private.can_read_event(event_id));
create policy event_people_insert on public.event_people for insert to authenticated
  with check (private.can_edit_event(event_id));
create policy event_people_update on public.event_people for update to authenticated
  using (private.can_edit_event(event_id)) with check (private.can_edit_event(event_id));
create policy event_people_delete on public.event_people for delete to authenticated
  using (private.can_edit_event(event_id));

create policy event_lodgings_select on public.event_lodgings for select to authenticated
  using (private.can_read_event(event_id));
create policy event_lodgings_insert on public.event_lodgings for insert to authenticated
  with check (private.can_edit_event(event_id));
create policy event_lodgings_update on public.event_lodgings for update to authenticated
  using (private.can_edit_event(event_id)) with check (private.can_edit_event(event_id));
create policy event_lodgings_delete on public.event_lodgings for delete to authenticated
  using (private.can_edit_event(event_id));

create trigger event_people_platform_audit after insert or update or delete on public.event_people
  for each row execute function private.audit_platform_write();
create trigger event_lodgings_platform_audit after insert or update or delete on public.event_lodgings
  for each row execute function private.audit_platform_write();

-- Orden completo de las personas, en una transacción. SECURITY INVOKER: aplica RLS.
create function public.set_people_order(p_event_id uuid, p_ids uuid[])
returns void
language plpgsql
volatile
security invoker
set search_path = ''
as $$
declare
  v_updated integer;
begin
  if p_ids is null or cardinality(p_ids) <> (select count(distinct i) from unnest(p_ids) i)
     or cardinality(p_ids) <> (select count(*) from public.event_people p where p.event_id = p_event_id) then
    raise exception 'INVALID_PAYLOAD' using errcode = 'P0001';
  end if;
  update public.event_people p set sort_order = (o.ord - 1)::smallint
  from unnest(p_ids) with ordinality as o(id, ord)
  where p.id = o.id and p.event_id = p_event_id;
  get diagnostics v_updated = row_count;
  if v_updated <> cardinality(p_ids) then
    raise exception 'NOT_FOUND' using errcode = 'P0001';
  end if;
end;
$$;
revoke execute on function public.set_people_order(uuid, uuid[]) from public, anon;
grant execute on function public.set_people_order(uuid, uuid[]) to authenticated;

-- 3. Lugares ---------------------------------------------------------------------
alter table public.event_locations
  add column kind text check (kind in ('ceremony', 'reception')),
  add column media_id uuid,
  add constraint event_locations_media_fkey foreign key (media_id, event_id)
    references public.event_media (id, event_id) on delete set null (media_id);
create index event_locations_media_idx on public.event_locations (media_id, event_id);
grant insert (kind, media_id), update (kind, media_id) on public.event_locations to authenticated;

-- 4. JSON de la invitación ---------------------------------------------------------
create function private.media_payload(p_media_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object('pathLarge', m.path_large, 'pathSmall', m.path_small,
                            'width', m.width, 'height', m.height, 'alt', m.alt_text)
  from public.event_media m where m.id = p_media_id;
$$;
revoke execute on function private.media_payload(uuid) from public, anon, authenticated;

create function private.section_is_visible(p_event_id uuid, p_type public.section_type)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.event_sections s
                 where s.event_id = p_event_id and s.type = p_type and s.is_visible);
$$;
revoke execute on function private.section_is_visible(uuid, public.section_type) from public, anon, authenticated;

-- Constructor único (0021) + tipo y foto de cada lugar, personas y hospedaje. Con la
-- sección oculta, personas y hospedaje no salen en la versión pública.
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
      ) || jsonb_strip_nulls(jsonb_build_object('kind', l.kind, 'photo', private.media_payload(l.media_id)))
      order by l.sort_order, l.created_at)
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
  || coalesce((
    select jsonb_build_object('people', jsonb_agg(
      jsonb_build_object('id', p.id, 'name', p.name)
      || jsonb_strip_nulls(jsonb_build_object('role', p.role, 'phrase', p.phrase, 'photo', private.media_payload(p.media_id)))
      order by p.sort_order, p.created_at))
    from public.event_people p
    where p.event_id = e.id and (not p_only_visible or private.section_is_visible(e.id, 'important_people'))
    having count(*) > 0
  ), '{}'::jsonb)
  || coalesce((
    select jsonb_build_object('lodgings', jsonb_agg(
      jsonb_build_object('id', h.id, 'name', h.name)
      || jsonb_strip_nulls(jsonb_build_object(
        'address', h.address, 'phone', h.phone, 'bookingUrl', h.booking_url,
        'discountCode', h.discount_code, 'priceNote', h.price_note, 'distanceNote', h.distance_note))
      order by h.sort_order, h.created_at))
    from public.event_lodgings h
    where h.event_id = e.id and (not p_only_visible or private.section_is_visible(e.id, 'lodging'))
    having count(*) > 0
  ), '{}'::jsonb)
  from public.events e
  where e.id = p_event_id;
$$;
