-- =============================================================================
-- 0025 · Pase digital y registro de entrada (MP+4, ADR-039)
--
-- 1. Token del pase, distinto del enlace personal: leer el QR en la puerta no da
--    acceso a la invitación ni a los datos bancarios (D-06).
-- 2. check_ins: entradas por número de personas. Solo se escribe con las RPC, que
--    bloquean el grupo para que dos escáneres no superen los pases.
-- =============================================================================

-- 1. Pase --------------------------------------------------------------------------
-- El valor por defecto es volátil: cada grupo existente recibe su propio token.
alter table public.guest_groups
  add column pass_token text not null unique default private.generate_token(18)
    check (pass_token ~ '^[A-Za-z0-9_-]{24}$');

-- Regenerar el enlace también cambia el pase: quien tuvo el enlace pudo verlo.
create or replace function public.regenerate_group_token(p_group_id uuid)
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
  set access_token = private.generate_token(18), pass_token = private.generate_token(18), token_rotated_at = now()
  where id = p_group_id
  returning access_token into v_token;
  return v_token;
end;
$$;

-- Igual que en 0019, más el pase de los grupos confirmados.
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
  v_attending integer;
begin
  if p_token is null or p_token !~ '^[A-Za-z0-9_-]{24}$' then
    return null;
  end if;
  select g.id, g.name, g.passes, g.event_id, g.pass_token into v_group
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

  select count(*) into v_attending
  from public.guests gu where gu.group_id = v_group.id and gu.rsvp_status = 'attending';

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
    -- Pase de acceso (MP+4): solo para grupos con alguien confirmado.
    'pass', case when v_attending > 0
      then jsonb_build_object('token', v_group.pass_token, 'people', v_attending) end,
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

-- 2. Entradas ------------------------------------------------------------------------
create table public.check_ins (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null,
  group_id uuid not null,
  people smallint not null check (people between 1 and 20),
  method text not null check (method in ('qr', 'manual')),
  client_submission_id uuid not null,
  created_at timestamptz not null default now(),
  created_by uuid references auth.users (id) on delete set null,
  -- Deshacer conserva el registro.
  voided_at timestamptz,
  voided_by uuid references auth.users (id) on delete set null,
  constraint check_ins_group_fkey foreign key (group_id, event_id)
    references public.guest_groups (id, event_id) on delete cascade,
  constraint check_ins_submission_unique unique (group_id, client_submission_id)
);
create index check_ins_event_idx on public.check_ins (event_id, created_at);

alter table public.check_ins enable row level security;
revoke all on public.check_ins from anon, authenticated;
grant all on public.check_ins to service_role;
grant select on public.check_ins to authenticated;
create policy check_ins_select on public.check_ins for select to authenticated
  using (private.can_read_event(event_id));
create trigger check_ins_platform_audit after insert or update or delete on public.check_ins
  for each row execute function private.audit_platform_write();

-- Registra la entrada de N personas. Un reintento con el mismo id no duplica.
create function public.register_check_in(p_event_id uuid, p_group_id uuid, p_people integer, p_method text, p_submission uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_passes integer;
  v_entered integer;
begin
  if p_event_id is null or not private.can_edit_event(p_event_id) then
    raise exception 'NOT_FOUND' using errcode = 'P0001';
  end if;
  if p_people is null or p_people not between 1 and 20 or p_submission is null
     or p_method is null or p_method not in ('qr', 'manual') then
    raise exception 'INVALID_PAYLOAD' using errcode = 'P0001';
  end if;
  -- Serializa los escáneres simultáneos del mismo grupo.
  select g.passes into v_passes from public.guest_groups g
  where g.id = p_group_id and g.event_id = p_event_id for update;
  if not found then
    raise exception 'NOT_FOUND' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.check_ins c where c.group_id = p_group_id and c.client_submission_id = p_submission) then
    return;
  end if;
  select coalesce(sum(c.people), 0) into v_entered
  from public.check_ins c where c.group_id = p_group_id and c.voided_at is null;
  if v_entered + p_people > v_passes then
    raise exception 'CHECK_IN_FULL' using errcode = 'P0001';
  end if;
  insert into public.check_ins (event_id, group_id, people, method, client_submission_id, created_by)
  values (p_event_id, p_group_id, p_people, p_method, p_submission, auth.uid());
end;
$$;

create function public.void_check_in(p_check_in_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_event uuid;
begin
  select c.event_id into v_event from public.check_ins c where c.id = p_check_in_id;
  if v_event is null or not private.can_edit_event(v_event) then
    raise exception 'NOT_FOUND' using errcode = 'P0001';
  end if;
  update public.check_ins set voided_at = now(), voided_by = auth.uid()
  where id = p_check_in_id and voided_at is null;
end;
$$;

revoke execute on function public.register_check_in(uuid, uuid, integer, text, uuid) from public, anon;
revoke execute on function public.void_check_in(uuid) from public, anon;
grant execute on function public.register_check_in(uuid, uuid, integer, text, uuid) to authenticated;
grant execute on function public.void_check_in(uuid) to authenticated;
