-- =============================================================================
-- 0001 · Base: esquema privado, tipos enumerados y utilidades
-- docs/database/schema.md §1, §2, §7
-- =============================================================================

-- Esquema para funciones auxiliares, triggers y lógica interna.
-- NO se expone por la API de datos (PostgREST solo publica `public`).
create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated, service_role;

-- -----------------------------------------------------------------------------
-- Tipos enumerados (schema.md §2)
-- -----------------------------------------------------------------------------
create type public.org_role as enum ('owner', 'editor', 'viewer');
create type public.member_invitation_status as enum ('pending', 'accepted', 'revoked');
create type public.event_type as enum ('wedding', 'xv');
create type public.event_status as enum ('draft', 'published', 'paused', 'archived');
create type public.section_type as enum (
  'cover', 'hosts', 'story', 'gallery', 'date', 'schedule',
  'location', 'countdown', 'dress_code', 'gifts', 'rsvp'
);
create type public.template_status as enum ('active', 'retired');
create type public.guest_kind as enum ('named', 'companion');
create type public.rsvp_status as enum ('pending', 'attending', 'declined');
create type public.rsvp_source as enum ('guest', 'organizer', 'open_rsvp');
create type public.group_source as enum ('manual', 'csv_import', 'open_rsvp');
create type public.open_rsvp_status as enum ('pending_review', 'approved', 'rejected');

-- -----------------------------------------------------------------------------
-- Utilidades
-- -----------------------------------------------------------------------------

-- Token aleatorio base64url sin relleno. 18 bytes => 24 caracteres (144 bits, ADR-012).
create function private.generate_token(p_bytes integer)
returns text
language sql
volatile
security definer
set search_path = ''
as $$
  select translate(
    rtrim(replace(encode(extensions.gen_random_bytes(p_bytes), 'base64'), e'\n', ''), '='),
    '+/', '-_'
  );
$$;

-- Validación de CLABE interbancaria (S-01): 18 dígitos y dígito verificador.
create function private.is_valid_clabe(p_clabe text)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_weights constant integer[] := array[3, 7, 1];
  v_sum integer := 0;
  i integer;
begin
  if p_clabe is null or p_clabe !~ '^[0-9]{18}$' then
    return false;
  end if;
  for i in 1..17 loop
    v_sum := v_sum + ((substr(p_clabe, i, 1)::integer * v_weights[((i - 1) % 3) + 1]) % 10);
  end loop;
  return ((10 - (v_sum % 10)) % 10) = substr(p_clabe, 18, 1)::integer;
end;
$$;

-- Auditoría: updated_at (tablas sin updated_by).
create function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- Auditoría: updated_at + updated_by (usuario del JWT; nulo en procesos de sistema).
create function private.set_audit_fields()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  new.updated_by := auth.uid();
  return new;
end;
$$;

-- Límite genérico de filas por evento. Uso: execute function private.enforce_max_rows('15').
create function private.enforce_max_rows()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_max integer := tg_argv[0]::integer;
  v_count integer;
begin
  execute format('select count(*) from %I.%I where event_id = $1', tg_table_schema, tg_table_name)
    into v_count
    using new.event_id;
  if v_count >= v_max then
    raise exception 'MAX_ROWS_EXCEEDED'
      using errcode = 'P0001', detail = format('%s: máximo %s por evento', tg_table_name, v_max);
  end if;
  return new;
end;
$$;
