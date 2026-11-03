-- =============================================================================
-- 0004 · Grupos, invitados, confirmaciones, RSVP abierto, rate limiting, vistas
-- docs/database/schema.md §4.15–§4.19, §5
-- =============================================================================

create table public.guest_groups (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  name text not null check (char_length(name) between 2 and 100),
  passes smallint not null check (passes between 1 and 20),
  phone_e164 text check (phone_e164 ~ '^\+[1-9][0-9]{7,14}$'),
  label text check (char_length(label) <= 40),
  internal_notes text check (char_length(internal_notes) <= 1000),
  access_token text not null unique default private.generate_token(18)
    check (access_token ~ '^[A-Za-z0-9_-]{24}$'),
  token_rotated_at timestamptz,
  source public.group_source not null default 'manual',
  sent_at timestamptz,
  first_opened_at timestamptz,
  last_opened_at timestamptz,
  open_count integer not null default 0 check (open_count >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  updated_by uuid references auth.users (id) on delete set null,
  constraint guest_groups_id_event_unique unique (id, event_id)
);
create index guest_groups_event_name_idx on public.guest_groups (event_id, name);
create index guest_groups_event_sent_idx on public.guest_groups (event_id, sent_at);
create trigger guest_groups_audit before update on public.guest_groups
  for each row execute function private.set_audit_fields();

create table public.guests (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null,
  event_id uuid not null,
  kind public.guest_kind not null default 'named',
  full_name text not null check (char_length(full_name) between 2 and 100),
  is_child boolean not null default false,
  rsvp_status public.rsvp_status not null default 'pending',
  dietary_notes text check (char_length(dietary_notes) <= 200),
  responded_at timestamptz,
  response_source public.rsvp_source,
  sort_order smallint not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  updated_by uuid references auth.users (id) on delete set null,
  constraint guests_group_fkey foreign key (group_id, event_id)
    references public.guest_groups (id, event_id) on delete cascade,
  constraint guests_companion_attends check (kind = 'named' or rsvp_status = 'attending')
);
create index guests_group_idx on public.guests (group_id, sort_order);
create index guests_event_status_idx on public.guests (event_id, rsvp_status);
create trigger guests_audit before update on public.guests
  for each row execute function private.set_audit_fields();

create table public.rsvp_responses (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null,
  group_id uuid not null,
  source public.rsvp_source not null,
  submitted_by uuid references auth.users (id) on delete set null,
  attending_count smallint not null check (attending_count >= 0),
  declined_count smallint not null check (declined_count >= 0),
  message text check (char_length(message) <= 500),
  snapshot jsonb not null check (jsonb_typeof(snapshot) = 'array'),
  created_at timestamptz not null default now(),
  constraint rsvp_responses_group_fkey foreign key (group_id, event_id)
    references public.guest_groups (id, event_id) on delete cascade
);
create index rsvp_responses_event_idx on public.rsvp_responses (event_id, created_at desc);
create index rsvp_responses_group_idx on public.rsvp_responses (group_id, created_at desc);

create table public.open_rsvp_submissions (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  full_name text not null check (char_length(full_name) between 2 and 100),
  attendees smallint not null check (attendees between 1 and 10),
  attending boolean not null,
  phone_e164 text check (phone_e164 ~ '^\+[1-9][0-9]{7,14}$'),
  message text check (char_length(message) <= 500),
  status public.open_rsvp_status not null default 'pending_review',
  reviewed_by uuid references auth.users (id) on delete set null,
  reviewed_at timestamptz,
  resulting_group_id uuid references public.guest_groups (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index open_rsvp_submissions_event_idx
  on public.open_rsvp_submissions (event_id, status, created_at desc);
create trigger open_rsvp_submissions_updated_at before update on public.open_rsvp_submissions
  for each row execute function private.set_updated_at();

-- Interna (ADR-015). Sin acceso para clientes.
create table public.rate_limit_buckets (
  key text not null,
  window_start timestamptz not null,
  hits integer not null default 1,
  primary key (key, window_start)
);

-- -----------------------------------------------------------------------------
-- Capacidad de grupos y eventos (RN-33 a RN-37, S-14)
-- -----------------------------------------------------------------------------
create function private.enforce_group_passes()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_event_total integer;
  v_named integer;
  v_attending integer;
begin
  select coalesce(sum(g.passes), 0) into v_event_total
  from public.guest_groups g
  where g.event_id = new.event_id and g.id <> new.id;
  if v_event_total + new.passes > 1000 then
    raise exception 'EVENT_PASSES_LIMIT' using errcode = 'P0001';
  end if;

  if tg_op = 'UPDATE' and new.passes < old.passes then
    select count(*) filter (where gu.kind = 'named'),
           count(*) filter (where gu.rsvp_status = 'attending')
      into v_named, v_attending
    from public.guests gu
    where gu.group_id = new.id;
    if new.passes < v_named or new.passes < v_attending then
      raise exception 'PASSES_BELOW_ASSIGNED'
        using errcode = 'P0001', detail = format('nominales=%s, asistentes=%s', v_named, v_attending);
    end if;
  end if;
  return new;
end;
$$;

create trigger guest_groups_passes before insert or update of passes on public.guest_groups
  for each row execute function private.enforce_group_passes();

-- Se evalúa DESPUÉS de escribir (cuenta la fila nueva) y bloquea el grupo para
-- serializar escrituras concurrentes del mismo grupo.
create function private.enforce_group_capacity()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_passes integer;
  v_named integer;
  v_attending integer;
begin
  select g.passes into v_passes from public.guest_groups g where g.id = new.group_id for update;
  select count(*) filter (where gu.kind = 'named'),
         count(*) filter (where gu.rsvp_status = 'attending')
    into v_named, v_attending
  from public.guests gu
  where gu.group_id = new.group_id;
  if v_named > v_passes then
    raise exception 'NAMED_EXCEEDS_PASSES' using errcode = 'P0001';
  end if;
  if v_attending > v_passes then
    raise exception 'PASSES_EXCEEDED' using errcode = 'P0001';
  end if;
  return null;
end;
$$;

create trigger guests_capacity after insert or update of group_id, kind, rsvp_status on public.guests
  for each row execute function private.enforce_group_capacity();

-- -----------------------------------------------------------------------------
-- Vistas (security_invoker: respetan RLS de las tablas base)
-- -----------------------------------------------------------------------------
create view public.guest_group_summary
with (security_invoker = true)
as
select
  g.id,
  g.event_id,
  g.name,
  g.passes,
  g.label,
  g.phone_e164,
  g.source,
  g.sent_at,
  g.first_opened_at,
  g.last_opened_at,
  g.open_count,
  g.created_at,
  coalesce(c.named_count, 0) as named_count,
  coalesce(c.named_attending, 0) as named_attending,
  coalesce(c.named_declined, 0) as named_declined,
  coalesce(c.named_pending, 0) as named_pending,
  coalesce(c.companions, 0) as companions,
  coalesce(c.named_attending, 0) + coalesce(c.companions, 0) as attending_total,
  coalesce(c.children_attending, 0) as children_attending,
  r.last_response_at,
  case
    when coalesce(c.named_count, 0) = 0 then
      case when r.last_response_at is null then 'no_response' else 'responded' end
    when coalesce(c.named_pending, 0) = 0 then 'responded'
    when coalesce(c.named_pending, 0) = c.named_count and r.last_response_at is null then 'no_response'
    else 'partial'
  end as rsvp_state
from public.guest_groups g
left join lateral (
  select
    count(*) filter (where gu.kind = 'named') as named_count,
    count(*) filter (where gu.kind = 'named' and gu.rsvp_status = 'attending') as named_attending,
    count(*) filter (where gu.kind = 'named' and gu.rsvp_status = 'declined') as named_declined,
    count(*) filter (where gu.kind = 'named' and gu.rsvp_status = 'pending') as named_pending,
    count(*) filter (where gu.kind = 'companion') as companions,
    count(*) filter (where gu.is_child and gu.rsvp_status = 'attending') as children_attending
  from public.guests gu
  where gu.group_id = g.id
) c on true
left join lateral (
  select max(rr.created_at) as last_response_at
  from public.rsvp_responses rr
  where rr.group_id = g.id
) r on true;

create view public.event_stats
with (security_invoker = true)
as
select
  e.id as event_id,
  count(s.id) as groups_total,
  coalesce(sum(s.passes), 0) as passes_total,
  coalesce(sum(s.attending_total), 0) as people_attending,
  coalesce(sum(s.named_declined), 0) as people_declined,
  coalesce(sum(s.named_pending), 0) as people_pending,
  coalesce(sum(s.passes - s.attending_total) filter (where s.rsvp_state = 'responded'), 0)
    as unused_passes,
  count(s.id) filter (where s.rsvp_state = 'no_response') as groups_no_response,
  count(s.id) filter (where s.rsvp_state = 'partial') as groups_partial,
  count(s.id) filter (where s.rsvp_state = 'responded') as groups_responded,
  count(s.id) filter (where s.sent_at is not null) as groups_sent,
  count(s.id) filter (where s.first_opened_at is not null) as groups_opened,
  coalesce(sum(s.children_attending), 0) as children_attending,
  (
    select count(*) from public.open_rsvp_submissions o
    where o.event_id = e.id and o.status = 'pending_review'
  ) as open_rsvp_pending
from public.events e
left join public.guest_group_summary s on s.event_id = e.id
group by e.id;
