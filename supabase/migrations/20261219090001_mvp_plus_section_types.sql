-- =============================================================================
-- 0022 · Tipos de sección de MP+2
-- Solo el enum: PostgreSQL no permite usar un valor nuevo en la misma transacción
-- que lo agrega. Las filas, tablas y el JSON están en 0023.
-- =============================================================================
alter type public.section_type add value if not exists 'important_people';
alter type public.section_type add value if not exists 'lodging';
alter type public.section_type add value if not exists 'quote';
alter type public.section_type add value if not exists 'social';
alter type public.section_type add value if not exists 'video';
