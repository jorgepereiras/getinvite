"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { canEditEvent, getEventAccess } from "@/features/events/data/queries";
import { type ActionResult, type FormState, fail, ok } from "@/lib/errors/action-result";
import { toActionError } from "@/lib/errors/to-action-error";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { DEFAULT_MESSAGES, MESSAGE_KINDS, validateTemplate } from "./domain/whatsapp";

/**
 * Textos de WhatsApp del evento: invitación, recordatorio y aviso (RN-66, MP+3). Se valida en el servidor (solo
 * variables del catálogo, {enlace} obligatorio, ≤ 1000); la base exige además
 * {enlace} y la longitud. "Restablecer" guarda null (texto predeterminado).
 */
const schema = z.object({
  eventId: z.uuid(),
  kind: z.enum(MESSAGE_KINDS).default("invitation"),
  intent: z.enum(["save", "reset"]),
  template: z.string().optional().transform((value) => (value ?? "").replace(/\r\n/g, "\n")),
});

export async function updateWhatsappTemplate(organizationId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = schema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return fail("VALIDATION", "Datos no válidos.");
  try {
    const access = await getEventAccess(organizationId, parsed.data.eventId);
    if (!access || !canEditEvent(access)) return fail("FORBIDDEN", "No tienes permiso para editar este evento.");

    const { kind } = parsed.data;
    let template: string | null = null;
    if (parsed.data.intent === "save") {
      const errors = validateTemplate(parsed.data.template, kind);
      if (errors.length) return fail("VALIDATION", "Revisa el mensaje.", { template: errors });
      template = parsed.data.template === DEFAULT_MESSAGES[kind][access.event.type] ? null : parsed.data.template;
    }
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase
      .from("events")
      .update(kind === "reminder" ? { reminder_template: template } : kind === "change" ? { change_template: template } : { whatsapp_template: template })
      .eq("id", access.event.id)
      .eq("organization_id", access.organization.id);
    if (error) return toActionError(error);
    revalidatePath(`/app/${access.organization.id}/events/${access.event.id}`, "layout");
    return ok(undefined, template === null ? "Se usará el mensaje predeterminado." : "Mensaje guardado.");
  } catch (error) {
    return toActionError(error);
  }
}

const noticeSchema = z.object({
  eventId: z.uuid(),
  intent: z.enum(["restart", "correct", "clear"]),
  text: z
    .string()
    .optional()
    .transform((value) => (value ?? "").replace(/\r\n/g, "\n").trim()),
});

/**
 * Qué cambió (aviso de cambio). "restart" empieza un aviso nuevo y todos vuelven a
 * quedar por avisar; "correct" solo corrige el texto; "clear" lo termina.
 */
export async function saveChangeNotice(organizationId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = noticeSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return fail("VALIDATION", "Datos no válidos.");
  const { intent, text } = parsed.data;
  if (intent !== "clear" && (text.length < 3 || text.length > 300)) {
    return fail("VALIDATION", "Revisa el texto.", { text: ["Escribe qué cambió, con 3 a 300 caracteres."] });
  }
  try {
    const access = await getEventAccess(organizationId, parsed.data.eventId);
    if (!access || !canEditEvent(access)) return fail("FORBIDDEN", "No tienes permiso para editar este evento.");
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.rpc("set_change_notice", {
      p_event_id: access.event.id,
      p_text: intent === "clear" ? null : text,
      p_restart: intent === "restart",
    });
    if (error) return toActionError(error);
    revalidatePath(`/app/${access.organization.id}/events/${access.event.id}/messages`);
    return ok(undefined, { restart: "Aviso listo. Envíalo a cada grupo.", correct: "Texto corregido.", clear: "Aviso terminado." }[intent]);
  } catch (error) {
    return toActionError(error);
  }
}

const markSchema = z.object({ eventId: z.uuid(), groupId: z.uuid(), kind: z.enum(["reminder", "change"]), sent: z.boolean() });

/** Marca un recordatorio o aviso como enviado al abrir WhatsApp, o lo desmarca. */
export async function markGroupMessage(organizationId: string, input: unknown): Promise<ActionResult> {
  const parsed = markSchema.safeParse(input);
  if (!parsed.success) return fail("VALIDATION", "Grupo no válido.");
  const { eventId, groupId, kind, sent } = parsed.data;
  try {
    const access = await getEventAccess(organizationId, eventId);
    if (!access || !canEditEvent(access)) return fail("FORBIDDEN", "No tienes permiso para editar este evento.");
    const supabase = await createSupabaseServerClient();
    // El grupo debe ser del evento verificado.
    const { data: group } = await supabase.from("guest_groups").select("id").eq("id", groupId).eq("event_id", access.event.id).maybeSingle();
    if (!group) return fail("NOT_FOUND", "No encontramos ese grupo.");
    const { error } = await supabase.rpc("mark_group_message", { p_group_id: group.id, p_kind: kind, p_done: sent });
    if (error) return toActionError(error);
    revalidatePath(`/app/${access.organization.id}/events/${access.event.id}/messages`);
    return ok(undefined, sent ? "Marcado como enviado." : "Marcado como no enviado.");
  } catch (error) {
    return toActionError(error);
  }
}
