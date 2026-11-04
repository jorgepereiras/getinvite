-- =============================================================================
-- 0019 · Confirmación de asistencia (F-10, F-11, F-12, RN-47 a RN-57, RN-71)
-- docs/architecture/rsvp.md
--
-- 1. Límite de frecuencia (ADR-015): contadores por ventana con clave HMAC.
-- 2. private.apply_group_rsvp: regla única de confirmación (pertenencia,
--    capacidad, acompañantes, historial, idempotencia por id de envío).
-- 3. submit_group_rsvp (invitado, service_role) y set_group_rsvp (organizador).
-- 4. register_invitation_open (aperturas) y get_group_invitation ampliada
--    (campos opcionales, estado del periodo, cuentas bancarias D-06).
-- =============================================================================

-- 1. Límite de frecuencia -------------------------------------------------------
-- p_key: HMAC calculado en el servidor (nunca IP en claro). Devuelve true si
-- la petición está dentro del límite.
create function public.check_rate_limit(p_key text, p_max integer, p_window_seconds integer)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_window timestamptz;
  v_hits integer;
begin
  if p_key is null or char_length(p_key) not between 8 and 200 or p_max < 1 or p_window_seconds < 1 then
    raise exception 'INVALID_PAYLOAD' using errcode = 'P0001';
  end if;
  v_window := to_timestamp(floor(extract(epoch from now()) / p_window_seconds) * p_window_seconds);
  insert into public.rate_limit_buckets as b (key, window_start, hits)
  values (p_key, v_window, 1)
  on conflict (key, window_start) do update set hits = b.hits + 1
  returning b.hits into v_hits;
  return v_hits <= p_max;
end;
$$;

create function public.purge_rate_limit_buckets()
returns integer
language sql
volatile
security definer
set search_path = ''
as $$
  with deleted as (
    delete from public.rate_limit_buckets where window_start < now() - interval '1 day' returning 1
  )
  select count(*)::integer from deleted;
$$;

revoke execute on function public.check_rate_limit(text, integer, integer) from public, anon, authenticated;
revoke execute on function public.purge_rate_limit_buckets() from public, anon, authenticated;
grant execute on function public.check_rate_limit(text, integer, integer) to service_role;
grant execute on function public.purge_rate_limit_buckets() to service_role;

-- 2. Idempotencia de envíos ------------------------------------------------------
alter table public.rsvp_responses add column client_submission_id uuid;
create unique index rsvp_responses_submission_idx
  on public.rsvp_responses (group_id, client_submission_id)
  where client_submission_id is not null;

-- Resumen vigente del grupo (respuesta de las RPC).
create function private.group_rsvp_summary(p_group_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'passes', g.passes,
    'attending', (select count(*) from public.guests gu where gu.group_id = g.id and gu.rsvp_status = 'attending'),
    'declined', (select count(*) from public.guests gu where gu.group_id = g.id and gu.rsvp_status = 'declined'),
    'pending', (select count(*) from public.guests gu where gu.group_id = g.id and gu.kind = 'named' and gu.rsvp_status = 'pending'),
    'companions', (select count(*) from public.guests gu where gu.group_id = g.id and gu.kind = 'companion'),
    'respondedAt', (select max(r.created_at) from public.rsvp_responses r where r.group_id = g.id)
  )
  from public.guest_groups g where g.id = p_group_id;
$$;

-- p_payload: {
--   responses: [{ guestId, status: 'attending'|'declined'|'pending', dietaryNotes? }],
--   companions: [{ fullName, dietaryNotes? }],
--   message?: text
-- }
-- 'pending' solo lo usa el organizador. El invitado debe responder por todos.
create function private.apply_group_rsvp(
  p_group_id uuid,
  p_payload jsonb,
  p_source public.rsvp_source,
  p_actor uuid,
  p_submission uuid
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_group record;
  v_ask_message boolean;
  v_ask_dietary boolean;
  v_named integer;
  v_answered integer;
  v_attending_named integer;
  v_companions integer;
  v_message text;
  v_snapshot jsonb;
  v_answers jsonb;
begin
  -- Serializa envíos concurrentes del mismo grupo.
  select g.id, g.event_id, g.passes into v_group from public.guest_groups g where g.id = p_group_id for update;
  if not found then
    raise exception 'NOT_FOUND' using errcode = 'P0001';
  end if;

  -- Reintento del mismo envío: no se duplica nada.
  if p_submission is not null and exists (
    select 1 from public.rsvp_responses r where r.group_id = p_group_id and r.client_submission_id = p_submission
  ) then
    return private.group_rsvp_summary(p_group_id) || jsonb_build_object('duplicate', true);
  end if;

  if jsonb_typeof(p_payload) is distinct from 'object'
     or jsonb_typeof(coalesce(p_payload -> 'responses', '[]'::jsonb)) <> 'array'
     or jsonb_typeof(coalesce(p_payload -> 'companions', '[]'::jsonb)) <> 'array'
     or jsonb_array_length(coalesce(p_payload -> 'responses', '[]'::jsonb)) > 20
     or jsonb_array_length(coalesce(p_payload -> 'companions', '[]'::jsonb)) > 20 then
    raise exception 'INVALID_PAYLOAD' using errcode = 'P0001';
  end if;

  select e.rsvp_ask_message, e.rsvp_ask_dietary into v_ask_message, v_ask_dietary
  from public.events e where e.id = v_group.event_id;

  -- Respuestas normalizadas (falla con INVALID_PAYLOAD si algún valor no es válido).
  begin
    select coalesce(jsonb_agg(jsonb_build_object(
             'guest_id', (r ->> 'guestId')::uuid,
             'status', (r ->> 'status')::public.rsvp_status,
             'dietary', nullif(btrim(r ->> 'dietaryNotes'), '')
           )), '[]'::jsonb)
      into v_answers
    from jsonb_array_elements(coalesce(p_payload -> 'responses', '[]'::jsonb)) r;
  exception when invalid_text_representation then
    raise exception 'INVALID_PAYLOAD' using errcode = 'P0001';
  end;
  if exists (
    select 1 from jsonb_to_recordset(v_answers) a(guest_id uuid, status public.rsvp_status, dietary text)
    where a.guest_id is null or a.status is null or char_length(a.dietary) > 200
  ) or (select count(distinct a.guest_id) <> count(*) from jsonb_to_recordset(v_answers) a(guest_id uuid)) then
    raise exception 'INVALID_PAYLOAD' using errcode = 'P0001';
  end if;

  -- Solo integrantes nominales de ESTE grupo, todos con respuesta.
  select count(*) into v_named from public.guests gu where gu.group_id = p_group_id and gu.kind = 'named';
  select count(*) into v_answered
  from jsonb_to_recordset(v_answers) a(guest_id uuid)
  join public.guests gu on gu.id = a.guest_id and gu.group_id = p_group_id and gu.kind = 'named';
  if v_answered <> jsonb_array_length(v_answers) then
    raise exception 'NOT_FOUND' using errcode = 'P0001';
  end if;
  if v_answered <> v_named
     or (p_source <> 'organizer' and exists (
       select 1 from jsonb_to_recordset(v_answers) a(status public.rsvp_status) where a.status = 'pending'
     )) then
    raise exception 'RSVP_INCOMPLETE' using errcode = 'P0001';
  end if;

  -- Acompañantes: nombre 2–100; asistentes ≤ pases.
  if exists (
    select 1 from jsonb_array_elements(coalesce(p_payload -> 'companions', '[]'::jsonb)) c
    where char_length(btrim(coalesce(c ->> 'fullName', ''))) not between 2 and 100
       or char_length(coalesce(c ->> 'dietaryNotes', '')) > 200
  ) then
    raise exception 'INVALID_PAYLOAD' using errcode = 'P0001';
  end if;
  select count(*) into v_attending_named from jsonb_to_recordset(v_answers) a(status public.rsvp_status) where a.status = 'attending';
  v_companions := jsonb_array_length(coalesce(p_payload -> 'companions', '[]'::jsonb));
  if v_attending_named + v_companions > v_group.passes then
    raise exception 'PASSES_EXCEEDED' using errcode = 'P0001';
  end if;

  v_message := nullif(btrim(coalesce(p_payload ->> 'message', '')), '');
  if char_length(v_message) > 500 then
    raise exception 'INVALID_PAYLOAD' using errcode = 'P0001';
  end if;
  if not v_ask_message and p_source = 'guest' then
    v_message := null;
  end if;

  -- Orden: primero se quitan acompañantes (no exceder pases a mitad de la transacción).
  delete from public.guests gu where gu.group_id = p_group_id and gu.kind = 'companion';

  update public.guests gu
  set rsvp_status = a.status,
      responded_at = case when a.status = 'pending' then null else now() end,
      response_source = case when a.status = 'pending' then null else p_source end,
      dietary_notes = case when a.status = 'attending' and (v_ask_dietary or p_source = 'organizer') then a.dietary end
  from jsonb_to_recordset(v_answers) a(guest_id uuid, status public.rsvp_status, dietary text)
  where gu.id = a.guest_id;

  insert into public.guests (group_id, event_id, kind, full_name, rsvp_status, responded_at, response_source, dietary_notes, sort_order)
  select p_group_id, v_group.event_id, 'companion', btrim(c.value ->> 'fullName'), 'attending', now(), p_source,
         case when v_ask_dietary or p_source = 'organizer' then nullif(btrim(c.value ->> 'dietaryNotes'), '') end,
         (100 + c.ordinality)::smallint
  from jsonb_array_elements(coalesce(p_payload -> 'companions', '[]'::jsonb)) with ordinality c;

  select coalesce(jsonb_agg(jsonb_build_object(
           'name', gu.full_name, 'kind', gu.kind, 'status', gu.rsvp_status, 'dietaryNotes', gu.dietary_notes
         ) order by gu.kind, gu.sort_order), '[]'::jsonb)
    into v_snapshot
  from public.guests gu where gu.group_id = p_group_id;

  insert into public.rsvp_responses (event_id, group_id, source, submitted_by, attending_count, declined_count, message, snapshot, client_submission_id)
  values (
    v_group.event_id, p_group_id, p_source, p_actor,
    v_attending_named + v_companions,
    (select count(*) from jsonb_to_recordset(v_answers) a(status public.rsvp_status) where a.status = 'declined'),
    v_message, v_snapshot, p_submission
  );

  return private.group_rsvp_summary(p_group_id) || jsonb_build_object('duplicate', false);
end;
$$;

-- 3a. Invitado (enlace personal): solo desde el servidor con service_role. ---------
create function public.submit_group_rsvp(p_token text, p_payload jsonb, p_submission_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_group record;
  v_invitation jsonb;
  v_deadline timestamptz;
begin
  if p_token is null or p_token !~ '^[A-Za-z0-9_-]{24}$' or p_submission_id is null then
    raise exception 'NOT_FOUND' using errcode = 'P0001';
  end if;
  select g.id, g.event_id into v_group from public.guest_groups g where g.access_token = p_token;
  if not found then
    raise exception 'NOT_FOUND' using errcode = 'P0001';
  end if;

  v_invitation := private.public_event_payload(v_group.event_id);
  if v_invitation is null or v_invitation ? 'unavailable' then
    raise exception 'NOT_FOUND' using errcode = 'P0001';
  end if;
  if not exists (
    select 1 from jsonb_array_elements(v_invitation -> 'sections') s where s ->> 'type' = 'rsvp'
  ) then
    raise exception 'RSVP_DISABLED' using errcode = 'P0001';
  end if;
  select e.rsvp_deadline into v_deadline from public.events e where e.id = v_group.event_id;
  if v_deadline is null or now() >= v_deadline then
    raise exception 'RSVP_CLOSED' using errcode = 'P0001';
  end if;

  return private.apply_group_rsvp(v_group.id, p_payload, 'guest', null, p_submission_id);
end;
$$;

-- 3b. Organizador (RN-52): también después de la fecha límite. --------------------
create function public.set_group_rsvp(p_group_id uuid, p_payload jsonb)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_event uuid;
begin
  select g.event_id into v_event from public.guest_groups g where g.id = p_group_id;
  if v_event is null or not private.can_edit_event(v_event) then
    raise exception 'NOT_FOUND' using errcode = 'P0001';
  end if;
  return private.apply_group_rsvp(p_group_id, p_payload, 'organizer', auth.uid(), null);
end;
$$;

-- 4a. Aperturas (RN-71) ------------------------------------------------------------
create function public.register_invitation_open(p_token text)
returns void
language sql
volatile
security definer
set search_path = ''
as $$
  update public.guest_groups g
  set open_count = g.open_count + 1,
      first_opened_at = coalesce(g.first_opened_at, now()),
      last_opened_at = now()
  where p_token ~ '^[A-Za-z0-9_-]{24}$' and g.access_token = p_token;
$$;

-- 4b. Enlace personal ampliado (sin datos de otros grupos ni notas internas) --------
create or replace function public.get_group_invitation(p_token text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_group record;
  v_invitation jsonb;
  v_event record;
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
  select e.rsvp_ask_message, e.rsvp_ask_dietary, e.rsvp_deadline into v_event
  from public.events e where e.id = v_group.event_id;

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
      ) order by gu.kind desc, gu.is_primary desc, gu.sort_order, gu.created_at)
      from public.guests gu
      where gu.group_id = v_group.id
    ), '[]'::jsonb),
    'rsvp', jsonb_build_object(
      'enabled', exists (select 1 from jsonb_array_elements(v_invitation -> 'sections') s where s ->> 'type' = 'rsvp'),
      'askMessage', v_event.rsvp_ask_message,
      'askDietary', v_event.rsvp_ask_dietary,
      'closed', v_event.rsvp_deadline is null or now() >= v_event.rsvp_deadline,
      'respondedAt', (select max(r.created_at) from public.rsvp_responses r where r.group_id = v_group.id),
      'message', (
        select r.message from public.rsvp_responses r
        where r.group_id = v_group.id and r.source = 'guest'
        order by r.created_at desc limit 1
      )
    ),
    -- D-06: datos bancarios solo en el enlace personal y si la sección de regalos es visible.
    'bankAccounts', case
      when exists (select 1 from jsonb_array_elements(v_invitation -> 'sections') s where s ->> 'type' = 'gift_registry')
      then coalesce((
        select jsonb_agg(jsonb_build_object(
          'id', b.id, 'holderName', b.holder_name, 'bankName', b.bank_name,
          'clabe', b.clabe, 'accountNumber', b.account_number, 'notes', b.notes
        ) order by b.sort_order, b.created_at)
        from public.gift_bank_accounts b where b.event_id = v_group.event_id
      ), '[]'::jsonb)
      else '[]'::jsonb
    end
  );
end;
$$;

revoke execute on function private.group_rsvp_summary(uuid) from public, anon, authenticated;
revoke execute on function private.apply_group_rsvp(uuid, jsonb, public.rsvp_source, uuid, uuid) from public, anon, authenticated;
revoke execute on function public.submit_group_rsvp(text, jsonb, uuid) from public, anon, authenticated;
revoke execute on function public.register_invitation_open(text) from public, anon, authenticated;
revoke execute on function public.set_group_rsvp(uuid, jsonb) from public, anon;
grant execute on function public.submit_group_rsvp(text, jsonb, uuid) to service_role;
grant execute on function public.register_invitation_open(text) to service_role;
grant execute on function public.set_group_rsvp(uuid, jsonb) to authenticated;
