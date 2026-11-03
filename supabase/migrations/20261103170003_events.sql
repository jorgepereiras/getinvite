-- =============================================================================
-- 0003 · Eventos, plantillas, secciones, imágenes, ubicaciones, programa, regalos
-- docs/database/schema.md §4.6–§4.14
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Catálogo de plantillas (UX-02). Datos de referencia: existen en todos los entornos.
-- -----------------------------------------------------------------------------
create table public.templates (
  id text primary key check (id ~ '^[a-z0-9-]{3,40}$'),
  name text not null check (char_length(name) between 2 and 60),
  event_types public.event_type[] not null check (cardinality(event_types) >= 1),
  status public.template_status not null default 'active',
  sort_order smallint not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger templates_updated_at before update on public.templates
  for each row execute function private.set_updated_at();

insert into public.templates (id, name, event_types, sort_order) values
  ('romantic', 'Romantic', '{wedding}', 1),
  ('elegant', 'Elegant', '{wedding,xv}', 2),
  ('celebration', 'Celebration', '{xv}', 3);

-- -----------------------------------------------------------------------------
-- Eventos (incluye los ajustes evaluados como event_settings)
-- -----------------------------------------------------------------------------
create table public.events (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete restrict,
  type public.event_type not null,
  name text not null check (char_length(name) between 3 and 100),
  slug text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{1,58}[a-z0-9]$'),
  status public.event_status not null default 'draft',
  timezone text not null,
  starts_at_local timestamp not null,
  starts_at timestamptz not null,
  rsvp_deadline_local timestamp,
  rsvp_deadline timestamptz,
  template_id text references public.templates (id) on delete restrict,
  theme jsonb not null default '{}'::jsonb
    check (jsonb_typeof(theme) = 'object' and pg_column_size(theme) <= 16384),
  cover_media_id uuid, -- FK agregada tras crear event_media
  open_rsvp_enabled boolean not null default false,
  open_rsvp_max_attendees smallint not null default 1 check (open_rsvp_max_attendees between 1 and 10),
  rsvp_ask_message boolean not null default false,
  rsvp_ask_dietary boolean not null default false,
  whatsapp_template text
    check (whatsapp_template is null
           or (char_length(whatsapp_template) <= 1000 and position('{enlace}' in whatsapp_template) > 0)),
  published_at timestamptz,
  archived_at timestamptz,
  deleted_at timestamptz,
  version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  updated_by uuid references auth.users (id) on delete set null,
  constraint events_rsvp_deadline_before_start check (rsvp_deadline is null or rsvp_deadline < starts_at)
);
create index events_organization_id_idx on public.events (organization_id) where deleted_at is null;
create index events_deleted_at_idx on public.events (deleted_at) where deleted_at is not null;

-- Funciones auxiliares de RLS por evento (rls-policies.md §3)
create function private.can_read_event(p_event uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.events e
    join public.organization_members m on m.organization_id = e.organization_id
    where e.id = p_event and e.deleted_at is null and m.user_id = (select auth.uid())
  );
$$;

create function private.can_edit_event(p_event uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.events e
    join public.organization_members m on m.organization_id = e.organization_id
    where e.id = p_event
      and e.deleted_at is null
      and e.status <> 'archived'
      and m.user_id = (select auth.uid())
      and m.role in ('owner', 'editor')
  );
$$;

create function private.is_event_owner(p_event uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.events e
    join public.organization_members m on m.organization_id = e.organization_id
    where e.id = p_event and m.user_id = (select auth.uid()) and m.role = 'owner'
  );
$$;

-- -----------------------------------------------------------------------------
-- Habilitación comercial por evento (D-01, F-03)
-- -----------------------------------------------------------------------------
create table public.event_enablements (
  event_id uuid primary key references public.events (id) on delete cascade,
  is_enabled boolean not null default false,
  enabled_until timestamptz,
  reference text check (char_length(reference) <= 200),
  updated_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger event_enablements_audit before update on public.event_enablements
  for each row execute function private.set_audit_fields();

-- -----------------------------------------------------------------------------
-- Secciones (ADR-027)
-- -----------------------------------------------------------------------------
create table public.event_sections (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  type public.section_type not null,
  is_visible boolean not null,
  sort_order smallint not null check (sort_order between 0 and 10),
  content jsonb not null default '{}'::jsonb
    check (jsonb_typeof(content) = 'object' and pg_column_size(content) <= 32768),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null,
  constraint event_sections_type_unique unique (event_id, type),
  constraint event_sections_order_unique unique (event_id, sort_order) deferrable initially deferred,
  constraint event_sections_cover_first check (type <> 'cover' or (is_visible and sort_order = 0))
);
create trigger event_sections_audit before update on public.event_sections
  for each row execute function private.set_audit_fields();

-- -----------------------------------------------------------------------------
-- Imágenes (F-08, D-05)
-- -----------------------------------------------------------------------------
create table public.event_media (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  path_large text not null,
  path_small text not null,
  width integer not null check (width between 1 and 4000),
  height integer not null check (height between 1 and 4000),
  bytes integer not null check (bytes > 0 and bytes <= 10485760),
  alt_text text check (char_length(alt_text) <= 150),
  gallery_position smallint check (gallery_position between 0 and 19),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  updated_by uuid references auth.users (id) on delete set null
);
create index event_media_event_id_idx on public.event_media (event_id);
create index event_media_gallery_idx on public.event_media (event_id, gallery_position)
  where gallery_position is not null;
create trigger event_media_audit before update on public.event_media
  for each row execute function private.set_audit_fields();

alter table public.events
  add constraint events_cover_media_id_fkey
  foreign key (cover_media_id) references public.event_media (id) on delete set null;

-- Rutas, cuota (60 MB) y galería (20) — RN-28, D-05
create function private.enforce_media_limits()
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
  if new.path_large <> v_prefix || '-1600.webp' or new.path_small <> v_prefix || '-800.webp' then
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

create trigger event_media_limits before insert or update on public.event_media
  for each row execute function private.enforce_media_limits();

-- -----------------------------------------------------------------------------
-- Ubicaciones, programa, regalos
-- -----------------------------------------------------------------------------
create table public.event_locations (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  name text not null check (char_length(name) between 2 and 100),
  address text not null check (char_length(address) between 5 and 300),
  maps_url text check (
    char_length(maps_url) <= 500
    and maps_url ~ '^https://((www\.)?google\.[a-z.]+/maps|maps\.google\.[a-z.]+/|maps\.app\.goo\.gl/|goo\.gl/maps/)'
  ),
  waze_url text check (
    char_length(waze_url) <= 500 and waze_url ~ '^https://((www|ul)\.)?waze\.com/'
  ),
  directions text check (char_length(directions) <= 500),
  sort_order smallint not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  updated_by uuid references auth.users (id) on delete set null,
  constraint event_locations_id_event_unique unique (id, event_id)
);
create index event_locations_event_idx on public.event_locations (event_id, sort_order);
create trigger event_locations_audit before update on public.event_locations
  for each row execute function private.set_audit_fields();
create trigger event_locations_max before insert on public.event_locations
  for each row execute function private.enforce_max_rows('5');

create table public.event_schedule_items (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  starts_at_local timestamp not null,
  title text not null check (char_length(title) between 2 and 100),
  description text check (char_length(description) <= 300),
  location_id uuid,
  sort_order smallint not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  updated_by uuid references auth.users (id) on delete set null,
  constraint event_schedule_items_location_fkey
    foreign key (location_id, event_id) references public.event_locations (id, event_id)
    on delete set null (location_id)
);
create index event_schedule_items_event_idx on public.event_schedule_items (event_id, starts_at_local);
create trigger event_schedule_items_audit before update on public.event_schedule_items
  for each row execute function private.set_audit_fields();
create trigger event_schedule_items_max before insert on public.event_schedule_items
  for each row execute function private.enforce_max_rows('15');

create table public.gift_registries (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  name text not null check (char_length(name) between 2 and 80),
  url text not null check (char_length(url) <= 500 and url ~ '^https://'),
  sort_order smallint not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  updated_by uuid references auth.users (id) on delete set null
);
create index gift_registries_event_idx on public.gift_registries (event_id, sort_order);
create trigger gift_registries_audit before update on public.gift_registries
  for each row execute function private.set_audit_fields();
create trigger gift_registries_max before insert on public.gift_registries
  for each row execute function private.enforce_max_rows('10');

-- PRIVADO (D-06): solo miembros y, en el futuro, la RPC de enlace personalizado.
create table public.gift_bank_accounts (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  holder_name text not null check (char_length(holder_name) between 2 and 100),
  bank_name text not null check (char_length(bank_name) between 2 and 60),
  clabe text check (clabe is null or private.is_valid_clabe(clabe)),
  account_number text check (account_number is null or account_number ~ '^[0-9]{4,30}$'),
  notes text check (char_length(notes) <= 200),
  sort_order smallint not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  updated_by uuid references auth.users (id) on delete set null,
  constraint gift_bank_accounts_has_number check (clabe is not null or account_number is not null)
);
create index gift_bank_accounts_event_idx on public.gift_bank_accounts (event_id, sort_order);
create trigger gift_bank_accounts_audit before update on public.gift_bank_accounts
  for each row execute function private.set_audit_fields();
create trigger gift_bank_accounts_max before insert on public.gift_bank_accounts
  for each row execute function private.enforce_max_rows('3');

-- -----------------------------------------------------------------------------
-- Invariantes del evento (RN-09, RN-11, RN-12, RN-13, RN-16, RN-55; ADR-017)
-- -----------------------------------------------------------------------------
create function private.events_before_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_missing text[] := '{}';
begin
  if not exists (select 1 from pg_catalog.pg_timezone_names tz where tz.name = new.timezone) then
    raise exception 'INVALID_TIMEZONE' using errcode = 'P0001';
  end if;

  new.slug := lower(new.slug);
  new.starts_at := new.starts_at_local at time zone new.timezone;
  new.rsvp_deadline := case
    when new.rsvp_deadline_local is null then null
    else new.rsvp_deadline_local at time zone new.timezone
  end;

  if tg_op = 'INSERT' then
    new.status := 'draft';
    new.published_at := null;
    new.archived_at := null;
    new.deleted_at := null;
    new.cover_media_id := null;
    new.version := 1;
  else
    if new.organization_id <> old.organization_id or new.type <> old.type then
      raise exception 'IMMUTABLE_FIELD' using errcode = 'P0001';
    end if;
    if new.slug <> old.slug and old.published_at is not null then
      raise exception 'SLUG_LOCKED' using errcode = 'P0001';
    end if;

    if new.deleted_at is distinct from old.deleted_at then
      if old.deleted_at is not null then
        raise exception 'EVENT_DELETED' using errcode = 'P0001';
      end if;
      if v_actor is not null and not private.is_event_owner(old.id) then
        raise exception 'OWNER_REQUIRED' using errcode = 'P0001';
      end if;
    end if;

    if new.status <> old.status then
      if not (
        (old.status = 'draft' and new.status = 'published')
        or (old.status = 'published' and new.status = 'paused')
        or (old.status = 'paused' and new.status = 'published')
        or (old.status in ('draft', 'published', 'paused') and new.status = 'archived')
      ) then
        raise exception 'INVALID_STATUS_TRANSITION'
          using errcode = 'P0001', detail = format('%s -> %s', old.status, new.status);
      end if;

      if new.status = 'archived' then
        if v_actor is not null and not private.is_event_owner(old.id) then
          raise exception 'OWNER_REQUIRED' using errcode = 'P0001';
        end if;
        new.archived_at := now();
      end if;

      if new.status = 'published' then
        if new.template_id is null then
          v_missing := v_missing || 'template'::text;
        end if;
        if not exists (select 1 from public.event_locations l where l.event_id = new.id) then
          v_missing := v_missing || 'location'::text;
        end if;
        if new.rsvp_deadline is null and exists (
          select 1 from public.event_sections s
          where s.event_id = new.id and s.type = 'rsvp' and s.is_visible
        ) then
          v_missing := v_missing || 'rsvp_deadline'::text;
        end if;
        if not exists (
          select 1 from public.event_enablements en
          where en.event_id = new.id
            and en.is_enabled
            and (en.enabled_until is null or en.enabled_until > now())
        ) then
          v_missing := v_missing || 'enablement'::text;
        end if;
        if cardinality(v_missing) > 0 then
          raise exception 'PUBLISH_REQUIREMENTS'
            using errcode = 'P0001', detail = array_to_string(v_missing, ',');
        end if;
        new.published_at := coalesce(old.published_at, now());
      end if;
    end if;

    -- Columnas gestionadas solo por este trigger
    if new.status = old.status then
      new.published_at := old.published_at;
      new.archived_at := old.archived_at;
    end if;
    new.version := old.version + 1;
  end if;

  if new.template_id is not null
     and (tg_op = 'INSERT' or new.template_id is distinct from old.template_id)
     and not exists (
       select 1 from public.templates t
       where t.id = new.template_id and t.status = 'active' and new.type = any (t.event_types)
     ) then
    raise exception 'TEMPLATE_NOT_COMPATIBLE' using errcode = 'P0001';
  end if;

  if new.cover_media_id is not null
     and (tg_op = 'INSERT' or new.cover_media_id is distinct from old.cover_media_id)
     and not exists (
       select 1 from public.event_media m where m.id = new.cover_media_id and m.event_id = new.id
     ) then
    raise exception 'COVER_NOT_IN_EVENT' using errcode = 'P0001';
  end if;

  return new;
end;
$$;

create trigger events_before_write
  before insert or update on public.events
  for each row execute function private.events_before_write();

create trigger events_audit before update on public.events
  for each row execute function private.set_audit_fields();

-- Crea habilitación y las 11 secciones con su orden y visibilidad por defecto.
create function private.events_after_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.event_enablements (event_id) values (new.id);

  insert into public.event_sections (event_id, type, is_visible, sort_order) values
    (new.id, 'cover', true, 0),
    (new.id, 'hosts', true, 1),
    (new.id, 'date', true, 2),
    (new.id, 'countdown', true, 3),
    (new.id, 'story', false, 4),
    (new.id, 'schedule', true, 5),
    (new.id, 'location', true, 6),
    (new.id, 'dress_code', true, 7),
    (new.id, 'gallery', false, 8),
    (new.id, 'gifts', false, 9),
    (new.id, 'rsvp', true, 10);
  return new;
end;
$$;

create trigger events_after_insert
  after insert on public.events
  for each row execute function private.events_after_insert();

-- RN-08: deshabilitar (o vencer) un evento publicado lo pausa.
create function private.enablement_after_update()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not new.is_enabled or (new.enabled_until is not null and new.enabled_until <= now()) then
    update public.events set status = 'paused' where id = new.event_id and status = 'published';
  end if;
  return new;
end;
$$;

create trigger event_enablements_after_update
  after update on public.event_enablements
  for each row execute function private.enablement_after_update();
