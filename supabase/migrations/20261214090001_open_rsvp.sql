-- =============================================================================
-- 0020 · Confirmación abierta desde el enlace general (F-13, RN-58 a RN-62, S-15)
-- docs/architecture/rsvp.md §7
--
-- 1. open_rsvp_submissions: nombres de acompañantes (S-05) e idempotencia.
-- 2. get_public_invitation: la configuración de la confirmación abierta se lee
--    EN VIVO (no requiere "Publicar cambios") y deja de contar como cambio sin
--    publicar en get_publication_state.
-- 3. submit_open_rsvp (service_role): solicitud pública → "por revisar".
-- 4. review_open_rsvp (owner/editor): aprobar como grupo nuevo, vincular a un
--    grupo existente o rechazar, de forma atómica y con historial.
-- =============================================================================

-- 1. Datos de la solicitud -----------------------------------------------------
alter table public.open_rsvp_submissions
  add column companion_names text[] not null default '{}'
    check (cardinality(companion_names) <= 9),
  add column client_submission_id uuid;

create unique index open_rsvp_submissions_submission_idx
  on public.open_rsvp_submissions (event_id, client_submission_id)
  where client_submission_id is not null;

-- 2. Lectura pública con la configuración vigente ------------------------------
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
  select e.id, e.open_rsvp_enabled, e.open_rsvp_max_attendees, e.rsvp_ask_message
    into v_event
  from public.events e
  where e.slug = lower(p_slug) and e.deleted_at is null;
  if not found then
    return null;
  end if;
  v_payload := private.public_event_payload(v_event.id);
  if v_payload is null or v_payload ? 'unavailable' then
    return v_payload;
  end if;
  return jsonb_set(v_payload, '{rsvp}', jsonb_build_object(
    'openRsvpEnabled', v_event.open_rsvp_enabled,
    'maxAttendees', v_event.open_rsvp_max_attendees,
    'askMessage', v_event.rsvp_ask_message
  ));
end;
$$;

-- La configuración de confirmación es operativa (Ajustes), no de diseño: no
-- marca la invitación como "con cambios sin publicar".
create or replace function public.get_publication_state(p_event_id uuid)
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
    'hasUnpublishedChanges', (v_current #- '{event,status}' #- '{rsvp}') is distinct from (v_snapshot #- '{event,status}' #- '{rsvp}')
  );
end;
$$;

-- 3. Solicitud pública -----------------------------------------------------------
-- p_payload: { fullName, attending: bool, attendees: int, companions: [text],
--              phone?: '+E164', message? }
-- Si no asiste, attendees se normaliza a 1 y no hay acompañantes.
create function public.submit_open_rsvp(p_slug text, p_payload jsonb, p_submission_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_event record;
  v_invitation jsonb;
  v_name text;
  v_attending boolean;
  v_attendees integer;
  v_companions text[];
  v_phone text;
  v_message text;
begin
  if p_slug is null or p_submission_id is null or jsonb_typeof(p_payload) is distinct from 'object' then
    raise exception 'INVALID_PAYLOAD' using errcode = 'P0001';
  end if;
  select e.id, e.open_rsvp_enabled, e.open_rsvp_max_attendees, e.rsvp_ask_message, e.rsvp_deadline
    into v_event
  from public.events e where e.slug = lower(p_slug) and e.deleted_at is null;
  if not found then
    raise exception 'NOT_FOUND' using errcode = 'P0001';
  end if;
  v_invitation := private.public_event_payload(v_event.id);
  if v_invitation is null or v_invitation ? 'unavailable' then
    raise exception 'NOT_FOUND' using errcode = 'P0001';
  end if;
  if not exists (select 1 from jsonb_array_elements(v_invitation -> 'sections') s where s ->> 'type' = 'rsvp') then
    raise exception 'RSVP_DISABLED' using errcode = 'P0001';
  end if;
  if not v_event.open_rsvp_enabled then
    raise exception 'OPEN_RSVP_DISABLED' using errcode = 'P0001';
  end if;
  if v_event.rsvp_deadline is null or now() >= v_event.rsvp_deadline then
    raise exception 'RSVP_CLOSED' using errcode = 'P0001';
  end if;

  -- Reintento del mismo envío.
  if exists (
    select 1 from public.open_rsvp_submissions o
    where o.event_id = v_event.id and o.client_submission_id = p_submission_id
  ) then
    return jsonb_build_object('received', true, 'duplicate', true);
  end if;

  -- Validación (la app valida antes con zod; aquí se repite).
  if jsonb_typeof(p_payload -> 'attending') is distinct from 'boolean'
     or jsonb_typeof(p_payload -> 'fullName') is distinct from 'string'
     or jsonb_typeof(coalesce(p_payload -> 'companions', '[]'::jsonb)) <> 'array'
     or jsonb_array_length(coalesce(p_payload -> 'companions', '[]'::jsonb)) > 9
     or (p_payload ? 'attendees' and jsonb_typeof(p_payload -> 'attendees') is distinct from 'number')
     or exists (
       select 1 from jsonb_array_elements(coalesce(p_payload -> 'companions', '[]'::jsonb)) c
       where jsonb_typeof(c) <> 'string'
          or char_length(regexp_replace(btrim(c #>> '{}'), '\s+', ' ', 'g')) not between 2 and 100
     ) then
    raise exception 'INVALID_PAYLOAD' using errcode = 'P0001';
  end if;
  -- Mismo criterio que la app: recorta y colapsa espacios.
  v_name := regexp_replace(btrim(p_payload ->> 'fullName'), '\s+', ' ', 'g');
  v_attending := (p_payload ->> 'attending')::boolean;
  if char_length(v_name) not between 2 and 100 then
    raise exception 'INVALID_PAYLOAD' using errcode = 'P0001';
  end if;
  select coalesce(array_agg(regexp_replace(btrim(c #>> '{}'), '\s+', ' ', 'g') order by c_ord), '{}')
    into v_companions
  from jsonb_array_elements(coalesce(p_payload -> 'companions', '[]'::jsonb)) with ordinality as x(c, c_ord);

  if v_attending then
    begin
      v_attendees := (p_payload ->> 'attendees')::integer;
    exception when others then
      raise exception 'INVALID_PAYLOAD' using errcode = 'P0001';
    end;
    if v_attendees is null or v_attendees < 1 or v_attendees > v_event.open_rsvp_max_attendees then
      raise exception 'TOO_MANY_ATTENDEES' using errcode = 'P0001';
    end if;
    -- S-05: cada acompañante con nombre.
    if cardinality(v_companions) <> v_attendees - 1 then
      raise exception 'INVALID_PAYLOAD' using errcode = 'P0001';
    end if;
  else
    v_attendees := 1;
    v_companions := '{}';
  end if;

  v_phone := nullif(btrim(coalesce(p_payload ->> 'phone', '')), '');
  if v_phone is not null and v_phone !~ '^\+[1-9][0-9]{7,14}$' then
    raise exception 'INVALID_PAYLOAD' using errcode = 'P0001';
  end if;
  v_message := nullif(btrim(coalesce(p_payload ->> 'message', '')), '');
  if char_length(v_message) > 500 then
    raise exception 'INVALID_PAYLOAD' using errcode = 'P0001';
  end if;
  if not v_event.rsvp_ask_message then
    v_message := null;
  end if;

  -- Tope de solicitudes sin revisar por evento (frena el abuso masivo).
  if (select count(*) from public.open_rsvp_submissions o
      where o.event_id = v_event.id and o.status = 'pending_review') >= 300 then
    raise exception 'OPEN_RSVP_LIMIT' using errcode = 'P0001';
  end if;

  insert into public.open_rsvp_submissions
    (event_id, full_name, attendees, attending, phone_e164, message, companion_names, client_submission_id)
  values
    (v_event.id, v_name, v_attendees, v_attending, v_phone, v_message, v_companions, p_submission_id);

  return jsonb_build_object('received', true, 'duplicate', false);
end;
$$;

-- 4. Revisión del organizador ------------------------------------------------------
-- p_decision: 'approve' | 'reject'. Con p_target_group_id (S-15) la persona se
-- vincula a ese grupo: si ya figura con el mismo nombre (sin acentos ni
-- mayúsculas) se actualiza su respuesta; si no, se agrega. Los acompañantes se
-- agregan. Sin grupo destino se crea un grupo nuevo (pases = asistentes).
create function public.review_open_rsvp(p_submission_id uuid, p_decision text, p_target_group_id uuid default null)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_sub record;
  v_group record;
  v_guest_id uuid;
  v_was_attending boolean := false;
  v_named integer;
  v_attending_now integer;
  v_snapshot jsonb;
  v_companion text;
  v_order integer;
begin
  select o.* into v_sub from public.open_rsvp_submissions o where o.id = p_submission_id for update;
  if not found or not private.can_edit_event(v_sub.event_id) then
    raise exception 'NOT_FOUND' using errcode = 'P0001';
  end if;
  if v_sub.status <> 'pending_review' then
    raise exception 'ALREADY_REVIEWED' using errcode = 'P0001';
  end if;
  if p_decision not in ('approve', 'reject') then
    raise exception 'INVALID_PAYLOAD' using errcode = 'P0001';
  end if;

  if p_decision = 'reject' then
    update public.open_rsvp_submissions
    set status = 'rejected', reviewed_by = auth.uid(), reviewed_at = now()
    where id = v_sub.id;
    return jsonb_build_object('status', 'rejected');
  end if;

  if p_target_group_id is null then
    -- Grupo nuevo: la persona como invitada principal + sus acompañantes.
    insert into public.guest_groups (event_id, name, passes, phone_e164, source)
    values (v_sub.event_id, v_sub.full_name, v_sub.attendees, v_sub.phone_e164, 'open_rsvp')
    returning id, event_id, passes into v_group;
    insert into public.guests (group_id, event_id, kind, full_name, is_primary, sort_order)
    values (v_group.id, v_group.event_id, 'named', v_sub.full_name, true, 0)
    returning id into v_guest_id;
  else
    select g.id, g.event_id, g.passes into v_group
    from public.guest_groups g
    where g.id = p_target_group_id and g.event_id = v_sub.event_id
    for update;
    if not found then
      raise exception 'NOT_FOUND' using errcode = 'P0001';
    end if;
    select gu.id, gu.rsvp_status = 'attending' into v_guest_id, v_was_attending
    from public.guests gu
    where gu.group_id = v_group.id and gu.kind = 'named'
      and private.normalize_person_name(gu.full_name) = private.normalize_person_name(v_sub.full_name)
    limit 1;

    -- Capacidad tras vincular (RN-36): nominales ≤ pases y asistentes ≤ pases.
    select count(*) filter (where gu.kind = 'named'),
           count(*) filter (where gu.rsvp_status = 'attending')
      into v_named, v_attending_now
    from public.guests gu where gu.group_id = v_group.id;
    if v_guest_id is null then
      v_named := v_named + 1;
    end if;
    v_attending_now := v_attending_now - (case when v_was_attending then 1 else 0 end)
                       + (case when v_sub.attending then v_sub.attendees else 0 end);
    if v_named > v_group.passes or v_attending_now > v_group.passes then
      raise exception 'PASSES_EXCEEDED' using errcode = 'P0001';
    end if;

    if v_guest_id is null then
      insert into public.guests (group_id, event_id, kind, full_name, sort_order)
      values (v_group.id, v_group.event_id, 'named', v_sub.full_name,
              (select coalesce(max(gu.sort_order), -1) + 1 from public.guests gu where gu.group_id = v_group.id and gu.kind = 'named'))
      returning id into v_guest_id;
    end if;
  end if;

  update public.guests
  set rsvp_status = case when v_sub.attending then 'attending'::public.rsvp_status else 'declined'::public.rsvp_status end,
      responded_at = now(),
      response_source = 'open_rsvp'
  where id = v_guest_id;

  select coalesce(max(gu.sort_order), 99) into v_order
  from public.guests gu where gu.group_id = v_group.id and gu.kind = 'companion';
  foreach v_companion in array v_sub.companion_names loop
    v_order := v_order + 1;
    insert into public.guests (group_id, event_id, kind, full_name, rsvp_status, responded_at, response_source, sort_order)
    values (v_group.id, v_group.event_id, 'companion', v_companion, 'attending', now(), 'open_rsvp', v_order);
  end loop;

  -- Historial (RN-51): misma instantánea que private.apply_group_rsvp.
  select coalesce(jsonb_agg(jsonb_build_object(
           'name', gu.full_name, 'kind', gu.kind, 'status', gu.rsvp_status, 'dietaryNotes', gu.dietary_notes
         ) order by gu.kind, gu.sort_order), '[]'::jsonb)
    into v_snapshot
  from public.guests gu where gu.group_id = v_group.id;
  insert into public.rsvp_responses (event_id, group_id, source, submitted_by, attending_count, declined_count, message, snapshot)
  values (
    v_group.event_id, v_group.id, 'open_rsvp', auth.uid(),
    case when v_sub.attending then v_sub.attendees else 0 end,
    case when v_sub.attending then 0 else 1 end,
    v_sub.message, v_snapshot
  );

  update public.open_rsvp_submissions
  set status = 'approved', reviewed_by = auth.uid(), reviewed_at = now(), resulting_group_id = v_group.id
  where id = v_sub.id;

  return jsonb_build_object('status', 'approved', 'groupId', v_group.id);
end;
$$;

revoke execute on function public.submit_open_rsvp(text, jsonb, uuid) from public, anon, authenticated;
grant execute on function public.submit_open_rsvp(text, jsonb, uuid) to service_role;
revoke execute on function public.review_open_rsvp(uuid, text, uuid) from public, anon;
grant execute on function public.review_open_rsvp(uuid, text, uuid) to authenticated;
