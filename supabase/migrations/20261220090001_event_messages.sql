-- =============================================================================
-- 0024 · Mensajes por WhatsApp (MP+3, ADR-038)
--
-- Recordatorios y avisos de cambio. El envío sigue siendo manual (wa.me, RN-65):
-- la base solo guarda los textos y cuándo se abrió cada mensaje por grupo.
-- =============================================================================

alter table public.events
  add column reminder_template text
    check (char_length(reminder_template) <= 1000 and position('{enlace}' in reminder_template) > 0),
  add column change_template text
    check (char_length(change_template) <= 1000 and position('{enlace}' in change_template) > 0
           and position('{cambio}' in change_template) > 0),
  -- Cambio vigente: qué cambió y desde cuándo se avisa. Uno nuevo reinicia la cuenta.
  add column change_notice text check (char_length(change_notice) between 3 and 300),
  add column change_notice_at timestamptz,
  add constraint events_change_notice_pair check ((change_notice is null) = (change_notice_at is null));

alter table public.guest_groups
  add column reminded_at timestamptz,
  add column change_notified_at timestamptz;

grant update (reminder_template, change_template, change_notice, change_notice_at) on public.events to authenticated;
grant update (reminded_at, change_notified_at) on public.guest_groups to authenticated;

-- Las fechas las pone la base para que "avisado después del cambio" no dependa del
-- reloj de cada servidor. SECURITY INVOKER: RLS decide quién puede escribir.
create function public.set_change_notice(p_event_id uuid, p_text text, p_restart boolean)
returns void
language plpgsql
volatile
security invoker
set search_path = ''
as $$
begin
  update public.events e
     set change_notice = p_text,
         change_notice_at = case
           when p_text is null then null
           when p_restart or e.change_notice_at is null then now()
           else e.change_notice_at
         end
   where e.id = p_event_id;
  if not found then
    raise exception 'NOT_FOUND' using errcode = 'P0001';
  end if;
end;
$$;

create function public.mark_group_message(p_group_id uuid, p_kind text, p_done boolean)
returns void
language plpgsql
volatile
security invoker
set search_path = ''
as $$
begin
  if p_kind is null or p_done is null or p_kind not in ('reminder', 'change') then
    raise exception 'INVALID_PAYLOAD' using errcode = 'P0001';
  end if;
  update public.guest_groups g
     set reminded_at = case when p_kind = 'reminder' then case when p_done then now() end else g.reminded_at end,
         change_notified_at = case when p_kind = 'change' then case when p_done then now() end else g.change_notified_at end
   where g.id = p_group_id;
  if not found then
    raise exception 'NOT_FOUND' using errcode = 'P0001';
  end if;
end;
$$;

revoke execute on function public.set_change_notice(uuid, text, boolean) from public, anon;
revoke execute on function public.mark_group_message(uuid, text, boolean) from public, anon;
grant execute on function public.set_change_notice(uuid, text, boolean) to authenticated;
grant execute on function public.mark_group_message(uuid, text, boolean) to authenticated;
