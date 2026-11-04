"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { canEditEvent, getEventAccess } from "@/features/events/data/queries";
import { type FormState, fail, ok } from "@/lib/errors/action-result";
import { toActionError } from "@/lib/errors/to-action-error";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { DEFAULT_TEMPLATES, validateTemplate } from "./domain/whatsapp";

/**
 * Mensaje de WhatsApp del evento (RN-66). Se valida en el servidor (solo
 * variables del catálogo, {enlace} obligatorio, ≤ 1000); la base exige además
 * {enlace} y la longitud. "Restablecer" guarda null (texto predeterminado).
 */
const schema = z.object({
  eventId: z.uuid(),
  intent: z.enum(["save", "reset"]),
  template: z.string().optional().transform((value) => (value ?? "").replace(/\r\n/g, "\n")),
});

export async function updateWhatsappTemplate(organizationId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = schema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return fail("VALIDATION", "Datos no válidos.");
  try {
    const access = await getEventAccess(organizationId, parsed.data.eventId);
    if (!access || !canEditEvent(access)) return fail("FORBIDDEN", "No tienes permiso para editar este evento.");

    let template: string | null = null;
    if (parsed.data.intent === "save") {
      const errors = validateTemplate(parsed.data.template);
      if (errors.length) return fail("VALIDATION", "Revisa el mensaje.", { template: errors });
      template = parsed.data.template === DEFAULT_TEMPLATES[access.event.type] ? null : parsed.data.template;
    }
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase
      .from("events")
      .update({ whatsapp_template: template })
      .eq("id", access.event.id)
      .eq("organization_id", access.organization.id);
    if (error) return toActionError(error);
    revalidatePath(`/app/${access.organization.id}/events/${access.event.id}`, "layout");
    return ok(undefined, template === null ? "Se usará el mensaje predeterminado." : "Mensaje guardado.");
  } catch (error) {
    return toActionError(error);
  }
}
