-- =============================================================================
-- 0005 · Privilegios y Row Level Security
-- docs/database/rls-policies.md — acceso mínimo necesario
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Privilegios: se parte de CERO para anon y authenticated.
--    (Supabase concede por defecto privilegios amplios en `public`.)
--    service_role conserva sus privilegios (solo servidor, ADR-005).
-- -----------------------------------------------------------------------------
revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
revoke execute on all functions in schema public from public, anon, authenticated;
revoke execute on all functions in schema private from public, anon, authenticated;

-- Objetos futuros creados por el rol de migraciones: sin privilegios por defecto.
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;
alter default privileges in schema private revoke execute on functions from public, anon, authenticated;

-- Funciones auxiliares usadas por las políticas (el esquema private no se expone por la API).
grant execute on function
  private.is_org_member(uuid),
  private.has_org_role(uuid, public.org_role[]),
  private.is_platform_operator(),
  private.shares_organization(uuid),
  private.can_read_event(uuid),
  private.can_edit_event(uuid),
  private.is_event_owner(uuid),
  -- Evaluadas con los privilegios de quien inserta: DEFAULT de guest_groups.access_token
  -- y CHECK de gift_bank_accounts.clabe.
  private.generate_token(integer),
  private.is_valid_clabe(text)
to authenticated;

-- -----------------------------------------------------------------------------
-- 2. Privilegios por columna para authenticated (rls-policies.md §4)
-- -----------------------------------------------------------------------------
grant select (id, email, full_name, last_organization_id, created_at, updated_at)
  on public.profiles to authenticated;
grant update (full_name, last_organization_id) on public.profiles to authenticated;

grant select on public.organizations to authenticated;
grant update (name) on public.organizations to authenticated;
grant delete on public.organizations to authenticated;

grant select on public.organization_members to authenticated;
grant update (role) on public.organization_members to authenticated;
grant delete on public.organization_members to authenticated;

grant select (id, organization_id, email, role, status, expires_at, accepted_at, created_at, created_by)
  on public.organization_invitations to authenticated;
grant insert (organization_id, email, role, token_hash) on public.organization_invitations to authenticated;
grant update (status) on public.organization_invitations to authenticated;

grant select on public.templates to authenticated;

grant select on public.events to authenticated;
grant insert (organization_id, type, name, slug, timezone, starts_at_local)
  on public.events to authenticated;
grant update (
  name, slug, status, timezone, starts_at_local, rsvp_deadline_local, template_id, theme,
  cover_media_id, open_rsvp_enabled, open_rsvp_max_attendees, rsvp_ask_message,
  rsvp_ask_dietary, whatsapp_template
) on public.events to authenticated;
-- deleted_at: solo mediante public.soft_delete_event (ver §5).

-- Sin `reference`: solo el operador la ve (mediante RPC en la iteración F-03).
grant select (event_id, is_enabled, enabled_until, updated_at) on public.event_enablements to authenticated;
grant update (is_enabled, enabled_until, reference) on public.event_enablements to authenticated;

grant select on public.event_sections to authenticated;
grant update (is_visible, sort_order, content) on public.event_sections to authenticated;

grant select on public.event_media to authenticated;
grant insert (id, event_id, path_large, path_small, width, height, bytes, alt_text, gallery_position)
  on public.event_media to authenticated;
grant update (alt_text, gallery_position) on public.event_media to authenticated;
grant delete on public.event_media to authenticated;

grant select on public.event_locations to authenticated;
grant insert (event_id, name, address, maps_url, waze_url, directions, sort_order)
  on public.event_locations to authenticated;
grant update (name, address, maps_url, waze_url, directions, sort_order)
  on public.event_locations to authenticated;
grant delete on public.event_locations to authenticated;

grant select on public.event_schedule_items to authenticated;
grant insert (event_id, starts_at_local, title, description, location_id, sort_order)
  on public.event_schedule_items to authenticated;
grant update (starts_at_local, title, description, location_id, sort_order)
  on public.event_schedule_items to authenticated;
grant delete on public.event_schedule_items to authenticated;

grant select on public.gift_registries to authenticated;
grant insert (event_id, name, url, sort_order) on public.gift_registries to authenticated;
grant update (name, url, sort_order) on public.gift_registries to authenticated;
grant delete on public.gift_registries to authenticated;

grant select on public.gift_bank_accounts to authenticated;
grant insert (event_id, holder_name, bank_name, clabe, account_number, notes, sort_order)
  on public.gift_bank_accounts to authenticated;
grant update (holder_name, bank_name, clabe, account_number, notes, sort_order)
  on public.gift_bank_accounts to authenticated;
grant delete on public.gift_bank_accounts to authenticated;

grant select on public.guest_groups to authenticated;
grant insert (event_id, name, passes, phone_e164, label, internal_notes) on public.guest_groups to authenticated;
grant update (name, passes, phone_e164, label, internal_notes, sent_at) on public.guest_groups to authenticated;
grant delete on public.guest_groups to authenticated;

-- Estado RSVP, tipo y acompañantes: solo mediante funciones (historial y reglas).
grant select on public.guests to authenticated;
grant insert (group_id, event_id, full_name, is_child, sort_order) on public.guests to authenticated;
grant update (full_name, is_child, sort_order) on public.guests to authenticated;
grant delete on public.guests to authenticated;

grant select on public.rsvp_responses to authenticated;
grant select on public.open_rsvp_submissions to authenticated;

grant select on public.guest_group_summary to authenticated;
grant select on public.event_stats to authenticated;

-- platform_operators y rate_limit_buckets: sin privilegios para clientes.

-- -----------------------------------------------------------------------------
-- 3. RLS activado en TODAS las tablas de public
-- -----------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.organizations enable row level security;
alter table public.organization_members enable row level security;
alter table public.organization_invitations enable row level security;
alter table public.platform_operators enable row level security;
alter table public.templates enable row level security;
alter table public.events enable row level security;
alter table public.event_enablements enable row level security;
alter table public.event_sections enable row level security;
alter table public.event_media enable row level security;
alter table public.event_locations enable row level security;
alter table public.event_schedule_items enable row level security;
alter table public.gift_registries enable row level security;
alter table public.gift_bank_accounts enable row level security;
alter table public.guest_groups enable row level security;
alter table public.guests enable row level security;
alter table public.rsvp_responses enable row level security;
alter table public.open_rsvp_submissions enable row level security;
alter table public.rate_limit_buckets enable row level security;

-- -----------------------------------------------------------------------------
-- 4. Políticas (una por operación; todas TO authenticated)
-- -----------------------------------------------------------------------------

-- profiles
create policy profiles_select on public.profiles for select to authenticated
  using (id = (select auth.uid()) or private.shares_organization(id));
create policy profiles_update on public.profiles for update to authenticated
  using (id = (select auth.uid()))
  with check (
    id = (select auth.uid())
    and (last_organization_id is null or private.is_org_member(last_organization_id))
  );

-- organizations
create policy organizations_select on public.organizations for select to authenticated
  using (private.is_org_member(id));
create policy organizations_update on public.organizations for update to authenticated
  using (private.has_org_role(id, '{owner}'))
  with check (private.has_org_role(id, '{owner}'));
create policy organizations_delete on public.organizations for delete to authenticated
  using (private.has_org_role(id, '{owner}'));

-- organization_members
create policy organization_members_select on public.organization_members for select to authenticated
  using (private.is_org_member(organization_id));
create policy organization_members_update on public.organization_members for update to authenticated
  using (private.has_org_role(organization_id, '{owner}'))
  with check (private.has_org_role(organization_id, '{owner}'));
create policy organization_members_delete on public.organization_members for delete to authenticated
  using (private.has_org_role(organization_id, '{owner}') or user_id = (select auth.uid()));

-- organization_invitations (solo owner)
create policy organization_invitations_select on public.organization_invitations for select to authenticated
  using (private.has_org_role(organization_id, '{owner}'));
create policy organization_invitations_insert on public.organization_invitations for insert to authenticated
  with check (private.has_org_role(organization_id, '{owner}') and status = 'pending');
create policy organization_invitations_update on public.organization_invitations for update to authenticated
  using (private.has_org_role(organization_id, '{owner}') and status = 'pending')
  with check (private.has_org_role(organization_id, '{owner}') and status = 'revoked');

-- templates (catálogo)
create policy templates_select on public.templates for select to authenticated
  using (true);

-- events
create policy events_select on public.events for select to authenticated
  using (deleted_at is null and private.is_org_member(organization_id));
create policy events_insert on public.events for insert to authenticated
  with check (private.has_org_role(organization_id, '{owner,editor}'));
create policy events_update on public.events for update to authenticated
  using (
    deleted_at is null
    and status <> 'archived'
    and private.has_org_role(organization_id, '{owner,editor}')
  )
  with check (private.has_org_role(organization_id, '{owner,editor}'));

-- event_enablements: miembros leen; solo el operador modifica
create policy event_enablements_select on public.event_enablements for select to authenticated
  using (private.can_read_event(event_id) or private.is_platform_operator());
create policy event_enablements_update on public.event_enablements for update to authenticated
  using (private.is_platform_operator())
  with check (private.is_platform_operator());

-- event_sections (filas creadas por trigger; solo se actualizan)
create policy event_sections_select on public.event_sections for select to authenticated
  using (private.can_read_event(event_id));
create policy event_sections_update on public.event_sections for update to authenticated
  using (private.can_edit_event(event_id))
  with check (private.can_edit_event(event_id));

-- Tablas hijas del evento con CRUD de editor
create policy event_media_select on public.event_media for select to authenticated
  using (private.can_read_event(event_id));
create policy event_media_insert on public.event_media for insert to authenticated
  with check (private.can_edit_event(event_id));
create policy event_media_update on public.event_media for update to authenticated
  using (private.can_edit_event(event_id)) with check (private.can_edit_event(event_id));
create policy event_media_delete on public.event_media for delete to authenticated
  using (private.can_edit_event(event_id));

create policy event_locations_select on public.event_locations for select to authenticated
  using (private.can_read_event(event_id));
create policy event_locations_insert on public.event_locations for insert to authenticated
  with check (private.can_edit_event(event_id));
create policy event_locations_update on public.event_locations for update to authenticated
  using (private.can_edit_event(event_id)) with check (private.can_edit_event(event_id));
create policy event_locations_delete on public.event_locations for delete to authenticated
  using (private.can_edit_event(event_id));

create policy event_schedule_items_select on public.event_schedule_items for select to authenticated
  using (private.can_read_event(event_id));
create policy event_schedule_items_insert on public.event_schedule_items for insert to authenticated
  with check (private.can_edit_event(event_id));
create policy event_schedule_items_update on public.event_schedule_items for update to authenticated
  using (private.can_edit_event(event_id)) with check (private.can_edit_event(event_id));
create policy event_schedule_items_delete on public.event_schedule_items for delete to authenticated
  using (private.can_edit_event(event_id));

create policy gift_registries_select on public.gift_registries for select to authenticated
  using (private.can_read_event(event_id));
create policy gift_registries_insert on public.gift_registries for insert to authenticated
  with check (private.can_edit_event(event_id));
create policy gift_registries_update on public.gift_registries for update to authenticated
  using (private.can_edit_event(event_id)) with check (private.can_edit_event(event_id));
create policy gift_registries_delete on public.gift_registries for delete to authenticated
  using (private.can_edit_event(event_id));

create policy gift_bank_accounts_select on public.gift_bank_accounts for select to authenticated
  using (private.can_read_event(event_id));
create policy gift_bank_accounts_insert on public.gift_bank_accounts for insert to authenticated
  with check (private.can_edit_event(event_id));
create policy gift_bank_accounts_update on public.gift_bank_accounts for update to authenticated
  using (private.can_edit_event(event_id)) with check (private.can_edit_event(event_id));
create policy gift_bank_accounts_delete on public.gift_bank_accounts for delete to authenticated
  using (private.can_edit_event(event_id));

create policy guest_groups_select on public.guest_groups for select to authenticated
  using (private.can_read_event(event_id));
create policy guest_groups_insert on public.guest_groups for insert to authenticated
  with check (private.can_edit_event(event_id));
create policy guest_groups_update on public.guest_groups for update to authenticated
  using (private.can_edit_event(event_id)) with check (private.can_edit_event(event_id));
create policy guest_groups_delete on public.guest_groups for delete to authenticated
  using (private.can_edit_event(event_id));

create policy guests_select on public.guests for select to authenticated
  using (private.can_read_event(event_id));
create policy guests_insert on public.guests for insert to authenticated
  with check (private.can_edit_event(event_id) and kind = 'named');
create policy guests_update on public.guests for update to authenticated
  using (private.can_edit_event(event_id)) with check (private.can_edit_event(event_id));
create policy guests_delete on public.guests for delete to authenticated
  using (private.can_edit_event(event_id));

-- Historial y RSVP abierto: solo lectura para miembros (escritura vía funciones)
create policy rsvp_responses_select on public.rsvp_responses for select to authenticated
  using (private.can_read_event(event_id));
create policy open_rsvp_submissions_select on public.open_rsvp_submissions for select to authenticated
  using (private.can_read_event(event_id));

-- platform_operators y rate_limit_buckets: RLS activo y SIN políticas (acceso denegado).

-- -----------------------------------------------------------------------------
-- 5. RPC del panel
-- -----------------------------------------------------------------------------

-- Eliminación lógica de un evento (S-09, RN-16). Justificación: RLS exige que la
-- fila resultante de un UPDATE siga siendo visible por la política SELECT, que
-- oculta los eventos eliminados; por eso no puede hacerse con un UPDATE directo.
create function public.soft_delete_event(p_event_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_event_owner(p_event_id) then
    raise exception 'OWNER_REQUIRED' using errcode = 'P0001';
  end if;
  update public.events set deleted_at = now()
  where id = p_event_id and deleted_at is null;
  if not found then
    raise exception 'NOT_FOUND' using errcode = 'P0001';
  end if;
end;
$$;

revoke execute on function public.soft_delete_event(uuid) from public, anon;
grant execute on function public.soft_delete_event(uuid) to authenticated;
