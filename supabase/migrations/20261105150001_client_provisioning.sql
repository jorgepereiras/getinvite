-- =============================================================================
-- 0018 · Alta de clientes por el superadmin y suscripción por evento
-- ADR-032 (actualización 2026-11-05), docs/architecture/platform-admin.md
--
-- 1. Solo el superadmin (aal2) crea eventos; los clientes editan los suyos.
-- 2. profiles.must_change_password: contraseña temporal entregada por el
--    superadmin; el cliente debe cambiarla al primer inicio de sesión.
-- 3. Suscripción unitaria por evento sobre event_enablements (vigencia +
--    referencia de pago) con historial y RPC administrativa.
-- =============================================================================

-- 1. Creación de eventos --------------------------------------------------------
drop policy events_insert on public.events;
create policy events_insert on public.events for insert to authenticated
  with check (private.is_platform_admin());

-- 2. Contraseña temporal ------------------------------------------------------------
alter table public.profiles add column must_change_password boolean not null default false;
grant select (must_change_password) on public.profiles to authenticated;
-- Sin UPDATE para clientes: se marca con la clave secreta (alta / nueva
-- contraseña temporal) y se limpia con complete_password_change().

create function public.complete_password_change()
returns void
language sql
volatile
security definer
set search_path = ''
as $$
  update public.profiles set must_change_password = false where id = (select auth.uid());
$$;
revoke execute on function public.complete_password_change() from public, anon;
grant execute on function public.complete_password_change() to authenticated;

-- 3. Suscripción por evento ---------------------------------------------------------
create table public.event_subscription_history (
  id bigint generated always as identity primary key,
  event_id uuid not null references public.events (id) on delete cascade,
  action text not null check (action in ('activated', 'renewed', 'cancelled')),
  enabled_until timestamptz,
  reference text check (char_length(reference) <= 200),
  notes text check (char_length(notes) <= 500),
  actor_id uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index event_subscription_history_event_idx on public.event_subscription_history (event_id, created_at desc);

alter table public.event_subscription_history enable row level security;
revoke all on public.event_subscription_history from anon, authenticated;
grant select on public.event_subscription_history to authenticated;
create policy event_subscription_history_select on public.event_subscription_history for select to authenticated
  using (private.is_platform_admin());

-- Activar / renovar (p_active = true, vigencia futura) o cancelar (p_active = false).
-- Cancelar o vencer pausa el evento publicado (trigger enablement_after_update).
create function public.admin_set_event_subscription(
  p_event_id uuid,
  p_active boolean,
  p_until timestamptz default null,
  p_reference text default null,
  p_notes text default null
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_was_active boolean;
  v_action text;
begin
  if not private.is_platform_admin() then
    raise exception 'NOT_FOUND' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.events e where e.id = p_event_id and e.deleted_at is null) then
    raise exception 'NOT_FOUND' using errcode = 'P0001';
  end if;
  if p_active and (p_until is null or p_until <= now()) then
    raise exception 'INVALID_SUBSCRIPTION_DATE' using errcode = 'P0001';
  end if;

  select en.is_enabled and (en.enabled_until is null or en.enabled_until > now())
    into v_was_active
  from public.event_enablements en where en.event_id = p_event_id for update;

  v_action := case when not p_active then 'cancelled' when coalesce(v_was_active, false) then 'renewed' else 'activated' end;

  update public.event_enablements
  set is_enabled = p_active,
      enabled_until = case when p_active then p_until else enabled_until end,
      reference = coalesce(nullif(btrim(p_reference), ''), reference)
  where event_id = p_event_id;

  insert into public.event_subscription_history (event_id, action, enabled_until, reference, notes, actor_id)
  values (p_event_id, v_action, case when p_active then p_until end, nullif(btrim(p_reference), ''), nullif(btrim(p_notes), ''), auth.uid());

  return jsonb_build_object('action', v_action);
end;
$$;
revoke execute on function public.admin_set_event_subscription(uuid, boolean, timestamptz, text, text) from public, anon;
grant execute on function public.admin_set_event_subscription(uuid, boolean, timestamptz, text, text) to authenticated;

-- Estado de la suscripción de los eventos de una organización (incluye la
-- referencia de pago, que los clientes no pueden leer).
create function public.admin_event_subscriptions(p_organization_id uuid)
returns table (
  event_id uuid,
  is_enabled boolean,
  enabled_until timestamptz,
  reference text,
  history jsonb
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.is_platform_admin() then
    raise exception 'NOT_FOUND' using errcode = 'P0001';
  end if;
  return query
  select e.id, en.is_enabled, en.enabled_until, en.reference,
         coalesce((
           select jsonb_agg(jsonb_build_object(
             'action', h.action, 'enabledUntil', h.enabled_until, 'reference', h.reference,
             'notes', h.notes, 'createdAt', h.created_at,
             'actorEmail', (select p.email from public.profiles p where p.id = h.actor_id)
           ) order by h.created_at desc)
           from public.event_subscription_history h where h.event_id = e.id
         ), '[]'::jsonb)
  from public.events e
  join public.event_enablements en on en.event_id = e.id
  where e.organization_id = p_organization_id and e.deleted_at is null;
end;
$$;
revoke execute on function public.admin_event_subscriptions(uuid) from public, anon;
grant execute on function public.admin_event_subscriptions(uuid) to authenticated;
