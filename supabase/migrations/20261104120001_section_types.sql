-- =============================================================================
-- 0011 · Tipos de sección del motor de invitaciones (ADR-028)
-- Alinea section_type con el catálogo del motor:
--   cover → hero · hosts → couple_or_host · date → event_details · gifts → gift_registry
--   nuevos: intro, footer
-- (Separado de 0012: un valor de enum nuevo no puede usarse en la misma transacción.)
-- =============================================================================
alter type public.section_type rename value 'cover' to 'hero';
alter type public.section_type rename value 'hosts' to 'couple_or_host';
alter type public.section_type rename value 'date' to 'event_details';
alter type public.section_type rename value 'gifts' to 'gift_registry';
alter type public.section_type add value if not exists 'intro' after 'couple_or_host';
alter type public.section_type add value if not exists 'footer';
