-- =============================================================================
-- 0009 · Módulo de eventos
-- - events.description: nota interna PRIVADA (solo el equipo; nunca se publica).
-- - is_slug_available: el slug es único en toda la plataforma, pero RLS solo deja
--   ver eventos propios; esta función responde únicamente sí/no, sin revelar a
--   qué organización pertenece un slug.
-- =============================================================================

alter table public.events
  add column description text check (char_length(description) <= 500);

grant insert (description) on public.events to authenticated;
grant update (description) on public.events to authenticated;

create function public.is_slug_available(p_slug text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(lower(p_slug), '') ~ '^[a-z0-9][a-z0-9-]{1,58}[a-z0-9]$'
     and not exists (select 1 from public.events e where e.slug = lower(p_slug));
$$;

revoke execute on function public.is_slug_available(text) from public, anon;
grant execute on function public.is_slug_available(text) to authenticated;
