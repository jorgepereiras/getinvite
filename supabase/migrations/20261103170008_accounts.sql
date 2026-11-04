-- =============================================================================
-- 0008 · Cuentas y organización inicial
-- - El registro acepta el nombre de la organización (metadato organization_name).
-- - RPC create_initial_organization: solo para usuarios SIN ninguna organización
--   (p. ej. si salieron de todas). No permite organizaciones adicionales (DB-03).
-- =============================================================================

create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_org_id uuid;
  v_name text;
  v_org_name text;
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

  -- Nombre elegido en el registro (validado en la app; aquí solo se acota).
  v_org_name := nullif(regexp_replace(trim(coalesce(new.raw_user_meta_data ->> 'organization_name', '')), '\s+', ' ', 'g'), '');
  if v_org_name is null or char_length(v_org_name) < 2 then
    v_org_name := 'Organización de ' || v_name;
  end if;
  v_org_name := left(v_org_name, 80);

  insert into public.organizations (name, is_personal, created_by)
  values (v_org_name, true, new.id)
  returning id into v_org_id;

  insert into public.profiles (id, email, full_name, last_organization_id)
  values (new.id, lower(coalesce(new.email, '')), v_name, v_org_id);

  insert into public.organization_members (organization_id, user_id, role)
  values (v_org_id, new.id, 'owner');

  return new;
end;
$$;

-- Crea la organización inicial del usuario actual si no pertenece a ninguna.
create function public.create_initial_organization(p_name text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_name text := left(regexp_replace(trim(coalesce(p_name, '')), '\s+', ' ', 'g'), 80);
  v_org_id uuid;
begin
  if v_user is null then
    raise exception 'UNAUTHENTICATED' using errcode = 'P0001';
  end if;
  if char_length(v_name) < 2 then
    raise exception 'INVALID_NAME' using errcode = 'P0001';
  end if;
  -- Serializa intentos simultáneos del mismo usuario.
  perform 1 from public.profiles where id = v_user for update;
  if exists (select 1 from public.organization_members where user_id = v_user) then
    raise exception 'ORGANIZATION_EXISTS' using errcode = 'P0001';
  end if;

  insert into public.organizations (name, is_personal, created_by)
  values (v_name, true, v_user)
  returning id into v_org_id;

  insert into public.organization_members (organization_id, user_id, role)
  values (v_org_id, v_user, 'owner');

  update public.profiles set last_organization_id = v_org_id where id = v_user;
  return v_org_id;
end;
$$;

revoke execute on function public.create_initial_organization(text) from public, anon;
grant execute on function public.create_initial_organization(text) to authenticated;
