-- =============================================================================
-- 0007 · Índices para claves foráneas usadas en borrados habituales
-- Origen: asesor de rendimiento de Supabase (unindexed_foreign_keys).
-- Las FK de auditoría a auth.users (created_by, updated_by, …) quedan sin índice
-- a propósito: solo se recorren al eliminar un usuario (operación excepcional).
-- =============================================================================

create index guests_group_event_fk_idx on public.guests (group_id, event_id);
create index rsvp_responses_group_event_fk_idx on public.rsvp_responses (group_id, event_id);
create index event_schedule_items_location_fk_idx
  on public.event_schedule_items (location_id, event_id) where location_id is not null;
create index events_cover_media_id_fk_idx on public.events (cover_media_id) where cover_media_id is not null;
create index events_template_id_fk_idx on public.events (template_id);
create index open_rsvp_submissions_resulting_group_fk_idx
  on public.open_rsvp_submissions (resulting_group_id) where resulting_group_id is not null;
create index profiles_last_organization_id_fk_idx
  on public.profiles (last_organization_id) where last_organization_id is not null;
