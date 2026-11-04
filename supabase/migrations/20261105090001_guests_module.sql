-- =============================================================================
-- 0016 · Módulo de invitados (F-09, F-10)
-- docs/architecture/guests.md, docs/database/schema.md §4.15–§4.16
--
-- 1. Invitado principal opcional (máximo uno por grupo, solo nominales).
-- 2. Nombres duplicados: bloqueados dentro del mismo grupo (comparación sin
--    mayúsculas, acentos ni espacios extra); entre grupos solo se advierte (app).
-- 3. RPC: set_primary_guest, move_guest, regenerate_group_token,
--    import_guest_groups (todo o nada) y get_group_invitation (service_role).
-- 4. private.public_event_payload: reglas de disponibilidad pública en un solo
--    lugar, usadas por get_public_invitation y get_group_invitation.
-- =============================================================================

-- 1. Invitado principal -------------------------------------------------------
alter table public.guests add column is_primary boolean not null default false;
alter table public.guests
  add constraint guests_primary_named check (not is_primary or kind = 'named');
create unique index guests_one_primary_per_group on public.guests (group_id) where is_primary;

grant update (is_primary) on public.guests to authenticated;

-- 2. Nombres duplicados dentro del grupo --------------------------------------
-- Normalización para comparar: sin acentos (vocales, ñ, ç), minúsculas y un
-- solo espacio. La app usa la misma regla (src/features/guests/domain/names.ts).
create function private.normalize_person_name(p_name text)
returns text
language sql
immutable
parallel safe
set search_path = ''
as $$
  select btrim(regexp_replace(
    lower(translate(
      p_name,
      'ÁÀÄÂÃáàäâãÉÈËÊéèëêÍÌÏÎíìïîÓÒÖÔÕóòöôõÚÙÜÛúùüûÑñÇç',
      'aaaaaaaaaaeeeeeeeeiiiiiiiioooooooooouuuuuuuunncc'
    )),
    '\s+', ' ', 'g'
  ));
$$;

create function private.enforce_unique_guest_name()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.kind <> 'named' then
    return new;
  end if;
  -- Serializa altas concurrentes del mismo grupo.
  perform 1 from public.guest_groups g where g.id = new.group_id for update;
  if exists (
    select 1
    from public.guests g
    where g.group_id = new.group_id
      and g.id <> new.id
      and g.kind = 'named'
      and private.normalize_person_name(g.full_name) = private.normalize_person_name(new.full_name)
  ) then
    raise exception 'DUPLICATE_GUEST_NAME' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

create trigger guests_unique_name before insert or update of full_name, group_id, kind on public.guests
  for each row execute function private.enforce_unique_guest_name();

-- 3a. Cambiar el invitado principal (o quitarlo con p_guest_id = null) ------------
create function public.set_primary_guest(p_group_id uuid, p_guest_id uuid)
returns void
language plpgsql
volatile
security invoker
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.guest_groups g
    where g.id = p_group_id and private.can_edit_event(g.event_id)
  ) then
    raise exception 'NOT_FOUND' using errcode = 'P0001';
  end if;

  update public.guests
  set is_primary = false
  where group_id = p_group_id and is_primary and (p_guest_id is null or id <> p_guest_id);

  if p_guest_id is not null then
    update public.guests
    set is_primary = true
    where id = p_guest_id and group_id = p_group_id and kind = 'named';
    if not found then
      raise exception 'NOT_FOUND' using errcode = 'P0001';
    end if;
  end if;
end;
$$;

-- 3b. Mover un invitado nominal a otro grupo del mismo evento (corrección) ------
-- Conserva su estado de confirmación; los triggers vuelven a validar capacidad
-- y nombres duplicados en el grupo destino. Deja de ser principal.
create function public.move_guest(p_guest_id uuid, p_target_group_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_guest record;
  v_target_event uuid;
  v_next smallint;
begin
  select gu.id, gu.event_id, gu.group_id, gu.kind into v_guest
  from public.guests gu where gu.id = p_guest_id;
  if not found or not private.can_edit_event(v_guest.event_id) then
    raise exception 'NOT_FOUND' using errcode = 'P0001';
  end if;
  select g.event_id into v_target_event from public.guest_groups g where g.id = p_target_group_id;
  if v_target_event is distinct from v_guest.event_id then
    raise exception 'NOT_FOUND' using errcode = 'P0001';
  end if;
  if v_guest.kind <> 'named' then
    raise exception 'INVALID_MOVE' using errcode = 'P0001';
  end if;
  if v_guest.group_id = p_target_group_id then
    return;
  end if;

  select coalesce(max(gu.sort_order), -1) + 1 into v_next
  from public.guests gu where gu.group_id = p_target_group_id;

  update public.guests
  set group_id = p_target_group_id, is_primary = false, sort_order = least(v_next, 32767)
  where id = p_guest_id;
end;
$$;

-- 3c. Regenerar el enlace personalizado (RN-43) -----------------------------------
create function public.regenerate_group_token(p_group_id uuid)
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_event uuid;
  v_token text;
begin
  select g.event_id into v_event from public.guest_groups g where g.id = p_group_id;
  if v_event is null or not private.can_edit_event(v_event) then
    raise exception 'NOT_FOUND' using errcode = 'P0001';
  end if;
  update public.guest_groups
  set access_token = private.generate_token(18), token_rotated_at = now()
  where id = p_group_id
  returning access_token into v_token;
  return v_token;
end;
$$;

-- 3d. Importación CSV todo o nada (RN-40) ---------------------------------------
-- p_groups: [{ name, passes, phone?, label?, guests: [{ fullName, isChild?, isPrimary? }] }]
-- La app valida antes con las mismas reglas; aquí los CHECK y triggers son la
-- última barrera y cualquier error revierte toda la importación.
create function public.import_guest_groups(p_event_id uuid, p_groups jsonb)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_group jsonb;
  v_guest jsonb;
  v_group_id uuid;
  v_groups integer := 0;
  v_guests integer := 0;
  v_order integer;
begin
  if not private.can_edit_event(p_event_id) then
    raise exception 'NOT_FOUND' using errcode = 'P0001';
  end if;
  if jsonb_typeof(p_groups) is distinct from 'array'
     or jsonb_array_length(p_groups) = 0
     or jsonb_array_length(p_groups) > 1000 then
    raise exception 'INVALID_PAYLOAD' using errcode = 'P0001';
  end if;

  for v_group in select value from jsonb_array_elements(p_groups) loop
    if jsonb_typeof(v_group->'guests') is distinct from 'array'
       or jsonb_array_length(v_group->'guests') > 20 then
      raise exception 'INVALID_PAYLOAD' using errcode = 'P0001';
    end if;

    insert into public.guest_groups (event_id, name, passes, phone_e164, label, source)
    values (
      p_event_id,
      v_group->>'name',
      (v_group->>'passes')::smallint,
      nullif(v_group->>'phone', ''),
      nullif(v_group->>'label', ''),
      'csv_import'
    )
    returning id into v_group_id;
    v_groups := v_groups + 1;
    v_order := 0;

    for v_guest in select value from jsonb_array_elements(v_group->'guests') loop
      insert into public.guests (group_id, event_id, full_name, is_child, is_primary, sort_order)
      values (
        v_group_id,
        p_event_id,
        v_guest->>'fullName',
        coalesce((v_guest->>'isChild')::boolean, false),
        coalesce((v_guest->>'isPrimary')::boolean, false),
        v_order
      );
      v_order := v_order + 1;
      v_guests := v_guests + 1;
    end loop;
  end loop;

  return jsonb_build_object('groups', v_groups, 'guests', v_guests);
end;
$$;

-- 4. Disponibilidad pública en un solo lugar -------------------------------------
-- null = no disponible (no existe, borrador, archivado, deshabilitado o sin
-- versión publicada); {"unavailable":"paused"} = pausado; si no, la instantánea.
create function private.public_event_payload(p_event_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_status public.event_status;
begin
  select e.status into v_status
  from public.events e
  join public.event_enablements en on en.event_id = e.id
  where e.id = p_event_id
    and e.deleted_at is null
    and e.status in ('published', 'paused')
    and en.is_enabled
    and (en.enabled_until is null or en.enabled_until > now());

  if not found then
    return null;
  end if;
  if v_status = 'paused' then
    return jsonb_build_object('unavailable', 'paused');
  end if;
  return (select p.payload from public.event_publications p where p.event_id = p_event_id);
end;
$$;

revoke execute on function private.public_event_payload(uuid) from public, anon, authenticated;

create or replace function public.get_public_invitation(p_slug text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_event_id uuid;
begin
  select e.id into v_event_id from public.events e where e.slug = lower(p_slug) and e.deleted_at is null;
  if v_event_id is null then
    return null;
  end if;
  return private.public_event_payload(v_event_id);
end;
$$;

-- Enlace personalizado: SOLO los datos del grupo dueño del token (RN-44).
-- Sin teléfono, etiqueta ni notas internas del grupo.
create function public.get_group_invitation(p_token text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_group record;
  v_invitation jsonb;
begin
  if p_token is null or p_token !~ '^[A-Za-z0-9_-]{24}$' then
    return null;
  end if;
  select g.id, g.name, g.passes, g.event_id into v_group
  from public.guest_groups g where g.access_token = p_token;
  if not found then
    return null;
  end if;

  v_invitation := private.public_event_payload(v_group.event_id);
  if v_invitation is null or v_invitation ? 'unavailable' then
    return v_invitation;
  end if;

  return jsonb_build_object(
    'invitation', v_invitation,
    'group', jsonb_build_object('name', v_group.name, 'passes', v_group.passes),
    'guests', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', gu.id,
        'fullName', gu.full_name,
        'kind', gu.kind,
        'isChild', gu.is_child,
        'isPrimary', gu.is_primary,
        'rsvpStatus', gu.rsvp_status,
        'dietaryNotes', gu.dietary_notes
      ) order by gu.is_primary desc, gu.sort_order, gu.created_at)
      from public.guests gu
      where gu.group_id = v_group.id
    ), '[]'::jsonb)
  );
end;
$$;

-- Permisos ----------------------------------------------------------------------
revoke execute on function public.set_primary_guest(uuid, uuid) from public, anon;
revoke execute on function public.move_guest(uuid, uuid) from public, anon;
revoke execute on function public.regenerate_group_token(uuid) from public, anon;
revoke execute on function public.import_guest_groups(uuid, jsonb) from public, anon;
grant execute on function public.set_primary_guest(uuid, uuid) to authenticated;
grant execute on function public.move_guest(uuid, uuid) to authenticated;
grant execute on function public.regenerate_group_token(uuid) to authenticated;
grant execute on function public.import_guest_groups(uuid, jsonb) to authenticated;

revoke execute on function public.get_group_invitation(text) from public, anon, authenticated;
grant execute on function public.get_group_invitation(text) to service_role;
