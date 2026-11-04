-- =============================================================================
-- 0010 · events.starts_at con DEFAULT
-- starts_at SIEMPRE lo calcula el trigger events_before_write a partir de
-- starts_at_local + timezone, y los clientes no tienen privilegio para escribirlo.
-- El DEFAULT solo evita que la columna figure como obligatoria al insertar
-- (tipos generados); el trigger lo reemplaza antes de guardar.
-- =============================================================================
alter table public.events alter column starts_at set default now();
