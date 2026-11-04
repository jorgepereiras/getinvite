-- =============================================================================
-- 0013 · Editor de invitaciones y publicación separada (ADR-029, reemplaza S-08)
--
-- - event_publications: instantánea del JSON publicado. La página pública lee
--   SOLO la instantánea; los cambios del editor (borrador) no se ven hasta
--   "Publicar cambios".
-- - La primera publicación (draft → published) crea la instantánea por trigger,
--   sea cual sea el camino (panel, operador, pruebas).
-- - publish_invitation: publica (si es borrador) y/o actualiza la instantánea.
-- - get_publication_state: fecha de publicación y si hay cambios sin publicar.
-- - save_invitation_draft: guardado atómico de tema + secciones con control de
--   versión. SECURITY INVOKER: aplica RLS y privilegios de columna del usuario.
-- =============================================================================

-- 1. Instantáneas publicadas --------------------------------------------------
create table public.event_publications (
  event_id uuid primary key references public.events (id) on delete cascade,
  payload jsonb not null check (jsonb_typeof(payload) = 'object'),
  published_at timestamptz not null default now(),
  published_by uuid references auth.users (id) on delete set null
);

alter table public.event_publications enable row level security;
revoke all on public.event_publications from anon, authenticated;
grant select (event_id, published_at, published_by) on public.event_publications to authenticated;

create policy event_publications_select on public.event_publications for select to authenticated
  using (private.can_read_event(event_id));

-- Escribe/actualiza la instantánea desde el estado actual (sin el estado del evento).
create function private.snapshot_invitation(p_event_id uuid)
returns void
language sql
volatile
security definer
set search_path = ''
as $$
  insert into public.event_publications (event_id, payload, published_at, published_by)
  values (p_event_id, private.invitation_payload(p_event_id, true), now(), auth.uid())
  on conflict (event_id) do update
    set payload = excluded.payload,
        published_at = excluded.published_at,
        published_by = excluded.published_by;
$$;
revoke execute on function private.snapshot_invitation(uuid) from public, anon, authenticated;

-- Primera publicación: instantánea automática (si aún no existe).
create function private.events_after_publish()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'published' and old.status = 'draft'
     and not exists (select 1 from public.event_publications p where p.event_id = new.id) then
    perform private.snapshot_invitation(new.id);
  end if;
  return null;
end;
$$;

create trigger events_after_publish
  after update of status on public.events
  for each row execute function private.events_after_publish();

-- Eventos ya publicados antes de esta migración: crear su instantánea.
insert into public.event_publications (event_id, payload)
select e.id, private.invitation_payload(e.id, true)
from public.events e
where e.status in ('published', 'paused') and e.deleted_at is null
on conflict (event_id) do nothing;

-- 2. Lectura pública: SIEMPRE la instantánea ----------------------------------
create or replace function public.get_public_invitation(p_slug text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_event record;
  v_payload jsonb;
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

  select p.payload into v_payload from public.event_publications p where p.event_id = v_event.id;
  return v_payload; -- null si nunca se generó (no debería ocurrir: trigger de publicación)
end;
$$;

-- 3. Publicar / publicar cambios ----------------------------------------------
create function public.publish_invitation(p_event_id uuid)
returns timestamptz
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_status public.event_status;
  v_published_at timestamptz;
begin
  if not private.can_edit_event(p_event_id) then
    raise exception 'NOT_FOUND' using errcode = 'P0001';
  end if;
  select e.status into v_status from public.events e where e.id = p_event_id for update;

  if v_status = 'draft' then
    -- El trigger events_before_write valida requisitos (PUBLISH_REQUIREMENTS).
    update public.events set status = 'published' where id = p_event_id;
  end if;

  perform private.snapshot_invitation(p_event_id);
  select p.published_at into v_published_at from public.event_publications p where p.event_id = p_event_id;
  return v_published_at;
end;
$$;

revoke execute on function public.publish_invitation(uuid) from public, anon;
grant execute on function public.publish_invitation(uuid) to authenticated;

-- 4. Estado de publicación para el panel ---------------------------------------
create function public.get_publication_state(p_event_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_snapshot jsonb;
  v_published_at timestamptz;
  v_current jsonb;
begin
  if not private.can_read_event(p_event_id) then
    raise exception 'NOT_FOUND' using errcode = 'P0001';
  end if;
  select p.payload, p.published_at into v_snapshot, v_published_at
  from public.event_publications p where p.event_id = p_event_id;

  if v_snapshot is null then
    return jsonb_build_object('publishedAt', null, 'hasUnpublishedChanges', false);
  end if;
  v_current := private.invitation_payload(p_event_id, true);
  return jsonb_build_object(
    'publishedAt', v_published_at,
    'hasUnpublishedChanges', (v_current #- '{event,status}') is distinct from (v_snapshot #- '{event,status}')
  );
end;
$$;

revoke execute on function public.get_publication_state(uuid) from public, anon;
grant execute on function public.get_publication_state(uuid) to authenticated;

-- 5. Guardado atómico del borrador ---------------------------------------------
-- p_sections: [{ id, isVisible, sortOrder, schemaVersion, config }] con TODAS las
-- secciones del evento. La forma de `config` la valida la app (zod) y además el
-- renderizador al leer (una sección inválida nunca rompe la invitación).
create function public.save_invitation_draft(
  p_event_id uuid,
  p_expected_version integer,
  p_theme jsonb,
  p_sections jsonb
)
returns integer
language plpgsql
volatile
security invoker
set search_path = ''
as $$
declare
  v_version integer;
  v_total integer;
  v_item jsonb;
  v_updated integer;
  v_new_version integer;
begin
  -- RLS de UPDATE: solo owner/editor, evento no archivado ni eliminado.
  select e.version into v_version from public.events e where e.id = p_event_id for update;
  if not found then
    raise exception 'NOT_FOUND' using errcode = 'P0001';
  end if;
  if v_version <> p_expected_version then
    raise exception 'VERSION_CONFLICT' using errcode = 'P0001';
  end if;
  if jsonb_typeof(p_sections) <> 'array' or jsonb_typeof(p_theme) <> 'object' then
    raise exception 'INVALID_PAYLOAD' using errcode = 'P0001';
  end if;

  select count(*) into v_total from public.event_sections s where s.event_id = p_event_id;
  if jsonb_array_length(p_sections) <> v_total then
    raise exception 'INVALID_SECTIONS' using errcode = 'P0001', detail = 'se requieren todas las secciones';
  end if;

  for v_item in select value from jsonb_array_elements(p_sections) loop
    update public.event_sections s
       set is_visible = (v_item ->> 'isVisible')::boolean,
           sort_order = (v_item ->> 'sortOrder')::smallint,
           schema_version = (v_item ->> 'schemaVersion')::smallint,
           content = v_item -> 'config'
     where s.id = (v_item ->> 'id')::uuid
       and s.event_id = p_event_id;
    get diagnostics v_updated = row_count;
    if v_updated <> 1 then
      raise exception 'INVALID_SECTIONS' using errcode = 'P0001', detail = 'sección ajena o inexistente';
    end if;
  end loop;

  update public.events set theme = p_theme where id = p_event_id
  returning version into v_new_version;
  return v_new_version;
end;
$$;

revoke execute on function public.save_invitation_draft(uuid, integer, jsonb, jsonb) from public, anon;
grant execute on function public.save_invitation_draft(uuid, integer, jsonb, jsonb) to authenticated;
