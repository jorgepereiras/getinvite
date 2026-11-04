-- =============================================================================
-- 0017 · Superadministrador de plataforma (ADR-032, iteración A)
-- docs/architecture/platform-admin.md
--
-- 1. private.is_platform_admin(): en platform_operators Y sesión con MFA (aal2).
-- 2. Acceso total: los auxiliares centrales de RLS devuelven verdadero para el
--    superadmin; todas las políticas existentes lo heredan sin reescribirse.
--    Las versiones *_strict conservan la membresía real.
-- 3. Bitácora de auditoría (solo inserción): escrituras del superadmin en
--    organizaciones ajenas (trigger) y lecturas sensibles (RPC desde el servidor).
-- 4. RPC del panel: rol propio, métricas, búsqueda de organizaciones y usuarios.
-- =============================================================================

-- 1. Rol ------------------------------------------------------------------------
create function private.is_platform_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select auth.jwt()) ->> 'aal', '') = 'aal2'
    and exists (
      select 1 from public.platform_operators o where o.user_id = (select auth.uid())
    );
$$;

-- El nombre anterior se conserva (políticas de event_enablements) con la nueva regla.
create or replace function private.is_platform_operator()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_platform_admin();
$$;

-- 2. Auxiliares: membresía real (strict) + acceso del superadmin ----------------
create function private.is_org_member_strict(p_org uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.organization_members m
    where m.organization_id = p_org and m.user_id = (select auth.uid())
  );
$$;

create or replace function private.is_org_member(p_org uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_org_member_strict(p_org) or private.is_platform_admin();
$$;

create or replace function private.has_org_role(p_org uuid, p_roles public.org_role[])
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.organization_members m
    where m.organization_id = p_org
      and m.user_id = (select auth.uid())
      and m.role = any (p_roles)
  ) or private.is_platform_admin();
$$;

create or replace function private.shares_organization(p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.organization_members mine
    join public.organization_members theirs on theirs.organization_id = mine.organization_id
    where mine.user_id = (select auth.uid()) and theirs.user_id = p_user
  ) or private.is_platform_admin();
$$;

create or replace function private.can_read_event(p_event uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.events e
    left join public.organization_members m
      on m.organization_id = e.organization_id and m.user_id = (select auth.uid())
    where e.id = p_event
      and e.deleted_at is null
      and (m.user_id is not null or private.is_platform_admin())
  );
$$;

create or replace function private.can_edit_event(p_event uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.events e
    left join public.organization_members m
      on m.organization_id = e.organization_id and m.user_id = (select auth.uid())
    where e.id = p_event
      and e.deleted_at is null
      and e.status <> 'archived'
      and (m.role in ('owner', 'editor') or private.is_platform_admin())
  );
$$;

create or replace function private.is_event_owner(p_event uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.events e
    left join public.organization_members m
      on m.organization_id = e.organization_id and m.user_id = (select auth.uid())
    where e.id = p_event
      and (m.role = 'owner' or private.is_platform_admin())
  );
$$;

revoke execute on function private.is_platform_admin() from public, anon;
revoke execute on function private.is_org_member_strict(uuid) from public, anon;
grant execute on function private.is_platform_admin() to authenticated;
grant execute on function private.is_org_member_strict(uuid) to authenticated;

-- 3. Bitácora --------------------------------------------------------------------
create table public.platform_audit_log (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  actor_id uuid references auth.users (id) on delete set null,
  action text not null check (action ~ '^[a-z_.]{3,60}$'),
  organization_id uuid, -- sin FK: la bitácora sobrevive a la organización
  entity text check (char_length(entity) <= 60),
  entity_id text check (char_length(entity_id) <= 100),
  details jsonb not null default '{}'::jsonb
    check (jsonb_typeof(details) = 'object' and pg_column_size(details) <= 4096)
);
create index platform_audit_log_created_idx on public.platform_audit_log (created_at desc);
create index platform_audit_log_org_idx on public.platform_audit_log (organization_id, created_at desc);
create index platform_audit_log_actor_idx on public.platform_audit_log (actor_id, created_at desc);

alter table public.platform_audit_log enable row level security;
revoke all on public.platform_audit_log from anon, authenticated;
grant select on public.platform_audit_log to authenticated;
create policy platform_audit_log_select on public.platform_audit_log for select to authenticated
  using (private.is_platform_admin());
-- Sin políticas ni privilegios de INSERT/UPDATE/DELETE: solo escriben las
-- funciones de abajo (SECURITY DEFINER). Nadie la edita ni la borra desde la API.

-- Escrituras del superadmin en organizaciones de las que NO es miembro.
-- Solo nombres de columnas modificadas (no valores: sin copiar datos privados).
-- Los efectos de otros triggers (pg_trigger_depth > 1) y los borrados en
-- cascada (el padre ya no existe) no se registran: basta con la operación que
-- los originó.
create function private.audit_platform_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row jsonb := to_jsonb(coalesce(new, old));
  v_org uuid;
  v_changed jsonb;
begin
  if pg_trigger_depth() > 1 or not private.is_platform_admin() then
    return null;
  end if;

  -- Borrado en cascada: el padre ya no existe al final de la sentencia.
  if tg_op = 'DELETE' and (
    (tg_table_name <> 'guest_groups' and v_row ? 'group_id'
      and not exists (select 1 from public.guest_groups g where g.id = (v_row ->> 'group_id')::uuid))
    or (tg_table_name <> 'events' and v_row ? 'event_id'
      and not exists (select 1 from public.events e where e.id = (v_row ->> 'event_id')::uuid))
    or (tg_table_name <> 'organizations' and v_row ? 'organization_id'
      and not exists (select 1 from public.organizations o where o.id = (v_row ->> 'organization_id')::uuid))
  ) then
    return null;
  end if;

  if tg_table_name = 'organizations' then
    v_org := (v_row ->> 'id')::uuid;
  elsif v_row ? 'organization_id' then
    v_org := (v_row ->> 'organization_id')::uuid;
  elsif v_row ? 'event_id' then
    select e.organization_id into v_org from public.events e where e.id = (v_row ->> 'event_id')::uuid;
  end if;

  if v_org is not null and private.is_org_member_strict(v_org) then
    return null;
  end if;

  if tg_op = 'UPDATE' then
    select coalesce(jsonb_agg(n.key), '[]'::jsonb) into v_changed
    from jsonb_each(to_jsonb(new)) n
    where n.value is distinct from (to_jsonb(old) -> n.key)
      and n.key not in ('updated_at', 'updated_by', 'version');
  end if;

  insert into public.platform_audit_log (actor_id, action, organization_id, entity, entity_id, details)
  values (
    auth.uid(),
    'write.' || lower(tg_op),
    v_org,
    tg_table_name,
    coalesce(v_row ->> 'id', v_row ->> 'event_id', v_row ->> 'user_id'),
    case when v_changed is null then '{}'::jsonb else jsonb_build_object('columns', v_changed) end
  );
  return null;
end;
$$;

do $$
declare
  v_table text;
begin
  foreach v_table in array array[
    'organizations', 'organization_members', 'organization_invitations',
    'events', 'event_enablements', 'event_sections', 'event_media', 'event_locations',
    'event_schedule_items', 'gift_registries', 'gift_bank_accounts',
    'guest_groups', 'guests', 'event_publications', 'rsvp_responses', 'open_rsvp_submissions'
  ] loop
    execute format(
      'create trigger %I after insert or update or delete on public.%I
         for each row execute function private.audit_platform_write()',
      v_table || '_platform_audit', v_table
    );
  end loop;
end;
$$;

-- Lecturas sensibles y acciones del panel (llamadas desde el servidor).
create function public.log_platform_access(
  p_action text,
  p_organization_id uuid default null,
  p_entity text default null,
  p_entity_id text default null,
  p_details jsonb default '{}'::jsonb
)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if not private.is_platform_admin() then
    raise exception 'NOT_FOUND' using errcode = 'P0001';
  end if;
  insert into public.platform_audit_log (actor_id, action, organization_id, entity, entity_id, details)
  values (auth.uid(), p_action, p_organization_id, p_entity, p_entity_id, coalesce(p_details, '{}'::jsonb));
end;
$$;

-- 4. RPC del panel ----------------------------------------------------------------
-- Rol del usuario actual: si está registrado como superadmin y si su sesión ya
-- tiene MFA. No revela nada de otros usuarios.
create function public.get_my_platform_role()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'isAdmin', exists (select 1 from public.platform_operators o where o.user_id = (select auth.uid())),
    'mfa', coalesce((select auth.jwt()) ->> 'aal', '') = 'aal2'
  );
$$;

create function public.admin_overview()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.is_platform_admin() then
    raise exception 'NOT_FOUND' using errcode = 'P0001';
  end if;
  return jsonb_build_object(
    'organizations', (select count(*) from public.organizations),
    'users', (select count(*) from auth.users),
    'usersLast30Days', (select count(*) from auth.users u where u.created_at > now() - interval '30 days'),
    'events', (
      select coalesce(jsonb_object_agg(s.status, s.total), '{}'::jsonb)
      from (select e.status, count(*) as total from public.events e where e.deleted_at is null group by e.status) s
    ),
    'guestGroups', (select count(*) from public.guest_groups),
    'guests', (select count(*) from public.guests),
    'mediaBytes', (select coalesce(sum(m.bytes), 0) from public.event_media m),
    'storageBytes', (
      select coalesce(sum((o.metadata ->> 'size')::bigint), 0)
      from storage.objects o where o.bucket_id = 'event-media'
    ),
    'admins', (select count(*) from public.platform_operators)
  );
end;
$$;

create function public.admin_search_organizations(p_query text default '', p_limit integer default 50)
returns table (
  id uuid,
  name text,
  created_at timestamptz,
  owner_email text,
  owner_name text,
  members bigint,
  events_total bigint,
  events_published bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_query text := '%' || replace(replace(replace(coalesce(btrim(p_query), ''), '\', '\\'), '%', '\%'), '_', '\_') || '%';
begin
  if not private.is_platform_admin() then
    raise exception 'NOT_FOUND' using errcode = 'P0001';
  end if;
  return query
  select o.id, o.name, o.created_at,
         owner_p.email, owner_p.full_name,
         (select count(*) from public.organization_members m where m.organization_id = o.id),
         (select count(*) from public.events e where e.organization_id = o.id and e.deleted_at is null),
         (select count(*) from public.events e where e.organization_id = o.id and e.deleted_at is null and e.status = 'published')
  from public.organizations o
  left join lateral (
    select p.email, p.full_name
    from public.organization_members m
    join public.profiles p on p.id = m.user_id
    where m.organization_id = o.id and m.role = 'owner'
    order by m.created_at
    limit 1
  ) owner_p on true
  where v_query = '%%'
     or o.name ilike v_query
     or owner_p.email ilike v_query
     or exists (
       select 1 from public.events e
       where e.organization_id = o.id and (e.slug ilike v_query or e.name ilike v_query)
     )
  order by o.created_at desc
  limit least(greatest(coalesce(p_limit, 50), 1), 200);
end;
$$;

create function public.admin_search_users(p_query text default '', p_limit integer default 50)
returns table (
  id uuid,
  email text,
  full_name text,
  created_at timestamptz,
  last_sign_in_at timestamptz,
  is_admin boolean,
  banned boolean,
  organizations jsonb
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_query text := '%' || replace(replace(replace(coalesce(btrim(p_query), ''), '\', '\\'), '%', '\%'), '_', '\_') || '%';
begin
  if not private.is_platform_admin() then
    raise exception 'NOT_FOUND' using errcode = 'P0001';
  end if;
  return query
  select u.id, u.email::text, p.full_name, u.created_at, u.last_sign_in_at,
         exists (select 1 from public.platform_operators o where o.user_id = u.id),
         coalesce(u.banned_until > now(), false),
         coalesce((
           select jsonb_agg(jsonb_build_object('id', org.id, 'name', org.name, 'role', m.role) order by org.name)
           from public.organization_members m
           join public.organizations org on org.id = m.organization_id
           where m.user_id = u.id
         ), '[]'::jsonb)
  from auth.users u
  left join public.profiles p on p.id = u.id
  where v_query = '%%' or u.email ilike v_query or p.full_name ilike v_query
  order by u.created_at desc
  limit least(greatest(coalesce(p_limit, 50), 1), 200);
end;
$$;

revoke execute on function public.log_platform_access(text, uuid, text, text, jsonb) from public, anon;
revoke execute on function public.get_my_platform_role() from public, anon;
revoke execute on function public.admin_overview() from public, anon;
revoke execute on function public.admin_search_organizations(text, integer) from public, anon;
revoke execute on function public.admin_search_users(text, integer) from public, anon;
grant execute on function public.log_platform_access(text, uuid, text, text, jsonb) to authenticated;
grant execute on function public.get_my_platform_role() to authenticated;
grant execute on function public.admin_overview() to authenticated;
grant execute on function public.admin_search_organizations(text, integer) to authenticated;
grant execute on function public.admin_search_users(text, integer) to authenticated;
