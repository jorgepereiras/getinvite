-- =============================================================================
-- 0002 · Identidad: perfiles, organizaciones, miembros, invitaciones, operadores
-- docs/database/schema.md §4.1–§4.5
-- =============================================================================

create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 80),
  is_personal boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  updated_by uuid references auth.users (id) on delete set null
);

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  full_name text not null check (char_length(full_name) between 2 and 80),
  last_organization_id uuid references public.organizations (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.organization_members (
  organization_id uuid not null references public.organizations (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role public.org_role not null,
  invited_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (organization_id, user_id)
);
create index organization_members_user_id_idx on public.organization_members (user_id);

create table public.organization_invitations (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  email text not null
    check (email = lower(email) and char_length(email) <= 254 and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  role public.org_role not null,
  token_hash bytea not null unique,
  status public.member_invitation_status not null default 'pending',
  expires_at timestamptz not null default (now() + interval '7 days'),
  accepted_by uuid references auth.users (id) on delete set null,
  accepted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  updated_by uuid references auth.users (id) on delete set null
);
create unique index organization_invitations_pending_email_idx
  on public.organization_invitations (organization_id, email)
  where status = 'pending';

create table public.platform_operators (
  user_id uuid primary key references auth.users (id) on delete cascade,
  note text check (char_length(note) <= 200),
  created_at timestamptz not null default now()
);

-- Auditoría
create trigger organizations_audit before update on public.organizations
  for each row execute function private.set_audit_fields();
create trigger profiles_updated_at before update on public.profiles
  for each row execute function private.set_updated_at();
create trigger organization_members_updated_at before update on public.organization_members
  for each row execute function private.set_updated_at();
create trigger organization_invitations_audit before update on public.organization_invitations
  for each row execute function private.set_audit_fields();

-- -----------------------------------------------------------------------------
-- Funciones auxiliares de RLS (rls-policies.md §3)
-- SECURITY DEFINER evita la recursión de políticas sobre organization_members.
-- -----------------------------------------------------------------------------
create function private.is_org_member(p_org uuid)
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

create function private.has_org_role(p_org uuid, p_roles public.org_role[])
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
  );
$$;

create function private.is_platform_operator()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.platform_operators o where o.user_id = (select auth.uid())
  );
$$;

create function private.shares_organization(p_user uuid)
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
  );
$$;

-- -----------------------------------------------------------------------------
-- Alta de usuario: perfil + organización personal + membresía owner (RN-02)
-- -----------------------------------------------------------------------------
create function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_org_id uuid;
  v_name text;
begin
  v_name := left(
    coalesce(
      nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''),
      nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
      'Usuario'
    ),
    80
  );
  if char_length(v_name) < 2 then
    v_name := 'Usuario';
  end if;

  insert into public.organizations (name, is_personal, created_by)
  values (left('Organización de ' || v_name, 80), true, new.id)
  returning id into v_org_id;

  insert into public.profiles (id, email, full_name, last_organization_id)
  values (new.id, lower(coalesce(new.email, '')), v_name, v_org_id);

  insert into public.organization_members (organization_id, user_id, role)
  values (v_org_id, new.id, 'owner');

  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- Mantiene profiles.email sincronizado con Auth.
create function private.sync_profile_email()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.profiles set email = lower(coalesce(new.email, '')) where id = new.id;
  return new;
end;
$$;

create trigger on_auth_user_email_updated
  after update of email on auth.users
  for each row
  when (old.email is distinct from new.email)
  execute function private.sync_profile_email();

-- -----------------------------------------------------------------------------
-- RN-05: una organización siempre conserva al menos un owner.
-- Se permite cuando la propia organización se está eliminando (cascada).
-- -----------------------------------------------------------------------------
create function private.ensure_org_has_owner()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (tg_op = 'DELETE' and old.role = 'owner')
     or (tg_op = 'UPDATE' and old.role = 'owner' and new.role <> 'owner') then
    if exists (select 1 from public.organizations o where o.id = old.organization_id)
       and not exists (
         select 1 from public.organization_members m
         where m.organization_id = old.organization_id
           and m.role = 'owner'
           and m.user_id <> old.user_id
       ) then
      raise exception 'LAST_OWNER'
        using errcode = 'P0001', detail = 'La organización debe tener al menos un propietario.';
    end if;
  end if;
  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

create trigger organization_members_keep_owner
  before update or delete on public.organization_members
  for each row execute function private.ensure_org_has_owner();
