-- =============================================================================
-- Prueba de humo de RLS e invariantes contra una base Supabase REAL.
--
-- Uso:  npx supabase db query --remote --yes -f supabase/tests/rls_smoke.sql
--
-- NO DEJA DATOS: todo ocurre en una sola transacción que SIEMPRE termina con una
-- excepción ("RESULTADOS …"), lo que revierte usuarios, eventos y archivos de prueba.
-- El resumen aparece en el mensaje de error: "N correctas, M fallidas" + detalle.
-- =============================================================================
begin;

create temp table _r (n serial, name text, ok boolean, info text) on commit drop;
grant all on _r to authenticated, anon;
grant usage, select on sequence _r_n_seq to authenticated, anon;

create function pg_temp.record(p_name text, p_ok boolean, p_info text default '')
returns void language sql as $$ insert into _r (name, ok, info) values (p_name, p_ok, p_info) $$;

-- Actúa como un usuario autenticado (claims como los entrega PostgREST).
create function pg_temp.login(p_uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', p_uid::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
  set local role authenticated;
end $$;

create function pg_temp.login_anon() returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', '', true);
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  set local role anon;
end $$;

create function pg_temp.logout() returns void language plpgsql as $$
begin
  reset role;
end $$;

-- Ejecuta SQL y espera éxito.
create function pg_temp.expect_ok(p_name text, p_sql text) returns void language plpgsql as $$
begin
  execute p_sql;
  perform pg_temp.record(p_name, true);
exception when others then
  perform pg_temp.record(p_name, false, sqlerrm);
end $$;

-- Ejecuta SQL y espera error (p_code = mensaje exacto esperado, o null para cualquier error).
create function pg_temp.expect_error(p_name text, p_sql text, p_code text default null)
returns void language plpgsql as $$
begin
  execute p_sql;
  perform pg_temp.record(p_name, false, 'no hubo error');
exception when others then
  perform pg_temp.record(p_name, p_code is null or sqlerrm = p_code, sqlerrm);
end $$;

-- Espera un número exacto de filas.
create function pg_temp.expect_count(p_name text, p_sql text, p_expected bigint)
returns void language plpgsql as $$
declare v bigint;
begin
  execute format('select count(*) from (%s) q', p_sql) into v;
  perform pg_temp.record(p_name, v = p_expected, format('obtenido %s, esperado %s', v, p_expected));
exception when others then
  perform pg_temp.record(p_name, false, sqlerrm);
end $$;

-- -----------------------------------------------------------------------------
-- Datos de prueba (se revierten)
-- -----------------------------------------------------------------------------
do $$
declare
  v_a1 uuid := gen_random_uuid(); v_a2 uuid := gen_random_uuid(); v_a3 uuid := gen_random_uuid();
  v_b1 uuid := gen_random_uuid(); v_op uuid := gen_random_uuid();
begin
  insert into auth.users (id, aud, role, email, raw_user_meta_data) values
    (v_a1, 'authenticated', 'authenticated', 'smoke.a1@example.test', '{"full_name":"Smoke A1"}'),
    (v_a2, 'authenticated', 'authenticated', 'smoke.a2@example.test', '{"full_name":"Smoke A2"}'),
    (v_a3, 'authenticated', 'authenticated', 'smoke.a3@example.test', '{"full_name":"Smoke A3"}'),
    (v_b1, 'authenticated', 'authenticated', 'smoke.b1@example.test', '{"full_name":"Smoke B1"}'),
    (v_op, 'authenticated', 'authenticated', 'smoke.op@example.test', '{"full_name":"Smoke OP"}');
  perform set_config('t.a1', v_a1::text, true);
  perform set_config('t.a2', v_a2::text, true);
  perform set_config('t.a3', v_a3::text, true);
  perform set_config('t.b1', v_b1::text, true);
  perform set_config('t.op', v_op::text, true);
  perform set_config('t.org_a', (select last_organization_id::text from public.profiles where id = v_a1), true);
  perform set_config('t.org_b', (select last_organization_id::text from public.profiles where id = v_b1), true);
  insert into public.organization_members (organization_id, user_id, role) values
    (current_setting('t.org_a')::uuid, v_a2, 'editor'),
    (current_setting('t.org_a')::uuid, v_a3, 'viewer');
  insert into public.platform_operators (user_id) values (v_op);
  perform pg_temp.record('alta de usuario crea perfil + organización + owner',
    current_setting('t.org_a', true) is not null
    and exists (select 1 from public.organization_members
                where user_id = v_a1 and role = 'owner' and organization_id = current_setting('t.org_a')::uuid));
end $$;

do $$ begin
  perform pg_temp.record('todas las tablas de public tienen RLS', not exists (
    select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity));
end $$;

-- Owner crea evento
do $$ begin
  perform pg_temp.login(current_setting('t.a1')::uuid);
  perform pg_temp.expect_ok('owner crea evento', format(
    $q$insert into public.events (organization_id, type, name, slug, timezone, starts_at_local)
       values (%L, 'wedding', 'Smoke Boda', 'smoke-test-' || substr(md5(random()::text), 1, 8),
               'America/Mexico_City', '2027-06-14 18:00')$q$, current_setting('t.org_a')));
  perform pg_temp.logout();
  perform set_config('t.event', (select id::text from public.events
                                 where organization_id = current_setting('t.org_a')::uuid limit 1), true);
  perform pg_temp.record('evento con 13 secciones y fila de habilitación',
    (select count(*) from public.event_sections where event_id = current_setting('t.event')::uuid) = 13
    and exists (select 1 from public.event_enablements where event_id = current_setting('t.event')::uuid));
end $$;

-- Aislamiento entre organizaciones
do $$ begin
  perform pg_temp.login(current_setting('t.b1')::uuid);
  perform pg_temp.expect_count('B no ve eventos de A', 'select * from public.events', 0);
  perform pg_temp.expect_count('B no ve secciones de A',
    format('select * from public.event_sections where event_id = %L', current_setting('t.event')), 0);
  perform pg_temp.expect_count('B no ve estadísticas de A', 'select * from public.event_stats', 0);
  perform pg_temp.logout();
end $$;

-- Roles
do $$ begin
  perform pg_temp.login(current_setting('t.a3')::uuid);
  perform pg_temp.expect_error('viewer no crea grupos', format(
    $q$insert into public.guest_groups (event_id, name, passes) values (%L, 'Grupo X', 2)$q$,
    current_setting('t.event')));
  perform pg_temp.logout();

  perform pg_temp.login(current_setting('t.a2')::uuid);
  perform pg_temp.expect_ok('editor crea grupo con token generado', format(
    $q$insert into public.guest_groups (event_id, name, passes) values (%L, 'Familia Smoke', 3)$q$,
    current_setting('t.event')));
  perform pg_temp.logout();
  perform set_config('t.group', (select id::text from public.guest_groups
                                 where event_id = current_setting('t.event')::uuid limit 1), true);
  perform pg_temp.record('token de 24 caracteres (gen_random_bytes de Supabase)',
    (select access_token ~ '^[A-Za-z0-9_-]{24}$' from public.guest_groups where id = current_setting('t.group')::uuid));

  perform pg_temp.login(current_setting('t.a2')::uuid);
  perform pg_temp.expect_ok('editor agrega invitados nominales', format(
    $q$insert into public.guests (group_id, event_id, full_name) values (%1$L, %2$L, 'Roberto'), (%1$L, %2$L, 'Lucía')$q$,
    current_setting('t.group'), current_setting('t.event')));
  perform pg_temp.expect_error('editor no cambia rsvp_status (privilegio de columna)',
    format($q$update public.guests set rsvp_status = 'attending' where group_id = %L$q$, current_setting('t.group')));
  perform pg_temp.expect_error('editor no cambia access_token',
    format($q$update public.guest_groups set access_token = 'x' where id = %L$q$, current_setting('t.group')));
  perform pg_temp.expect_error('pases por debajo de nominales (RN-37)',
    format($q$update public.guest_groups set passes = 1 where id = %L$q$, current_setting('t.group')),
    'PASSES_BELOW_ASSIGNED');
  perform pg_temp.expect_error('editor no archiva', format(
    $q$update public.events set status = 'archived' where id = %L$q$, current_setting('t.event')), 'OWNER_REQUIRED');
  perform pg_temp.expect_error('editor no elimina', format(
    $q$select public.soft_delete_event(%L)$q$, current_setting('t.event')), 'OWNER_REQUIRED');
  perform pg_temp.logout();
end $$;

-- Publicación y operador
do $$ begin
  perform pg_temp.login(current_setting('t.a1')::uuid);
  perform pg_temp.expect_error('publicar sin requisitos', format(
    $q$update public.events set status = 'published' where id = %L$q$, current_setting('t.event')),
    'PUBLISH_REQUIREMENTS');
  -- RLS filtra la fila: el UPDATE no falla pero no afecta nada (se verifica abajo).
  perform pg_temp.expect_ok('miembro intenta habilitar su propio evento (sin efecto)', format(
    $q$update public.event_enablements set is_enabled = true where event_id = %L$q$, current_setting('t.event')));
  perform pg_temp.expect_error('miembro no lee la referencia de pago', format(
    $q$select reference from public.event_enablements where event_id = %L$q$, current_setting('t.event')));
  perform pg_temp.logout();

  perform pg_temp.record('el intento del miembro no habilitó el evento', not (
    select is_enabled from public.event_enablements where event_id = current_setting('t.event')::uuid));

  perform pg_temp.login(current_setting('t.op')::uuid);
  perform pg_temp.expect_ok('operador habilita', format(
    $q$update public.event_enablements set is_enabled = true, reference = 'smoke' where event_id = %L$q$,
    current_setting('t.event')));
  perform pg_temp.expect_count('operador no ve invitados', 'select * from public.guest_groups', 0);
  perform pg_temp.logout();

  perform pg_temp.login(current_setting('t.a1')::uuid);
  perform pg_temp.expect_ok('owner completa requisitos y publica', format(
    $q$update public.events set template_id = 'romantic', rsvp_deadline_local = '2027-05-15 23:59' where id = %1$L;
       insert into public.event_locations (event_id, name, address) values (%1$L, 'Jardín', 'Av. Siempre Viva 123');
       update public.events set status = 'published' where id = %1$L$q$, current_setting('t.event')));
  perform pg_temp.expect_error('slug bloqueado tras publicar', format(
    $q$update public.events set slug = 'otro-smoke-slug' where id = %L$q$, current_setting('t.event')), 'SLUG_LOCKED');
  perform pg_temp.logout();
  perform pg_temp.record('starts_at en UTC desde la zona del evento',
    (select to_char(starts_at at time zone 'UTC', 'YYYY-MM-DD HH24:MI') = '2027-06-15 00:00'
     from public.events where id = current_setting('t.event')::uuid));
end $$;

-- Storage real
do $$
declare v_good text := format('org/%s/event/%s/%s-1600.webp', current_setting('t.org_a'), current_setting('t.event'), gen_random_uuid());
begin
  perform pg_temp.record('bucket event-media configurado (público, 5 MB, 3 tipos)', exists (
    select 1 from storage.buckets where id = 'event-media' and public and file_size_limit = 5242880
      and cardinality(allowed_mime_types) = 3));
  perform pg_temp.login(current_setting('t.a2')::uuid);
  perform pg_temp.expect_ok('editor sube a la ruta de su evento', format(
    $q$insert into storage.objects (bucket_id, name, owner) values ('event-media', %L, auth.uid())$q$, v_good));
  perform pg_temp.logout();
  perform pg_temp.login(current_setting('t.b1')::uuid);
  perform pg_temp.expect_error('otra organización no sube a esa ruta', format(
    $q$insert into storage.objects (bucket_id, name, owner) values ('event-media', %L, auth.uid())$q$,
    replace(v_good, '-1600', '-800')));
  perform pg_temp.logout();
end $$;

-- anon y tablas internas
do $$ begin
  perform pg_temp.login_anon();
  perform pg_temp.expect_error('anon no lee templates', 'select * from public.templates');
  perform pg_temp.expect_error('anon no lee events', 'select * from public.events');
  perform pg_temp.expect_error('anon no ejecuta soft_delete_event',
    format($q$select public.soft_delete_event(%L)$q$, current_setting('t.event')));
  perform pg_temp.logout();
  perform pg_temp.login(current_setting('t.a1')::uuid);
  perform pg_temp.expect_error('authenticated no lee platform_operators', 'select * from public.platform_operators');
  perform pg_temp.expect_error('authenticated no lee rate_limit_buckets', 'select * from public.rate_limit_buckets');
  perform pg_temp.expect_error('último owner no abandona (RN-05)', format(
    $q$delete from public.organization_members where user_id = auth.uid() and organization_id = %L$q$,
    current_setting('t.org_a')), 'LAST_OWNER');
  perform pg_temp.expect_ok('owner elimina lógicamente', format(
    $q$select public.soft_delete_event(%L)$q$, current_setting('t.event')));
  perform pg_temp.expect_count('evento eliminado no es visible', 'select * from public.events', 0);
  perform pg_temp.logout();
end $$;

-- Resumen: SIEMPRE aborta la transacción (nada se guarda).
do $$
declare v_pass int; v_fail int; v_detail text;
begin
  select count(*) filter (where ok), count(*) filter (where not ok) into v_pass, v_fail from _r;
  select string_agg(format('%s %s%s', case when ok then '✓' else '✗' end, name,
                           case when ok then '' else ' :: ' || info end), E'\n' order by n)
    into v_detail from _r;
  raise exception E'RESULTADOS: % correctas, % fallidas\n%', v_pass, v_fail, v_detail;
end $$;
