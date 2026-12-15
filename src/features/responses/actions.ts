"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { canEditEvent, getEventAccess } from "@/features/events/data/queries";
import { type ActionResult, fail, ok } from "@/lib/errors/action-result";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * Revisión de la confirmación abierta (F-13, RN-60, S-15). Solo owner/editor
 * con el evento no archivado; `review_open_rsvp` repite la verificación
 * (`can_edit_event`), bloquea la solicitud y aplica todo en una transacción.
 */

const reviewSchema = z.object({
  eventId: z.uuid(),
  submissionId: z.uuid(),
  decision: z.enum(["approve", "reject"]),
  targetGroupId: z.uuid().nullable().optional(),
});

const REVIEW_ERRORS: Record<string, string> = {
  ALREADY_REVIEWED: "Esta respuesta ya fue revisada. Recarga la página.",
  PASSES_EXCEEDED: "El grupo elegido no tiene lugares suficientes. Aumenta sus pases o elige otro grupo.",
  NAMED_EXCEEDS_PASSES: "El grupo elegido no tiene lugares suficientes. Aumenta sus pases o elige otro grupo.",
  EVENT_PASSES_LIMIT: "Llegaste al máximo de 1000 pases para este evento.",
  NOT_FOUND: "No encontramos la respuesta o el grupo. Recarga la página.",
  INVALID_PAYLOAD: "No pudimos procesar la revisión. Recarga la página e inténtalo de nuevo.",
};

export async function reviewOpenRsvp(organizationId: string, input: unknown): Promise<ActionResult<{ groupId: string | null }>> {
  const parsed = reviewSchema.safeParse(input);
  if (!parsed.success) return fail("VALIDATION", REVIEW_ERRORS.INVALID_PAYLOAD!);
  const { eventId, submissionId, decision, targetGroupId } = parsed.data;

  const access = await getEventAccess(organizationId, eventId);
  if (!access || !canEditEvent(access)) return fail("FORBIDDEN", "No tienes permiso para revisar las confirmaciones de este evento.");

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("review_open_rsvp", {
    p_submission_id: submissionId,
    p_decision: decision,
    // Sin grupo destino, el argumento toma su valor por defecto (null): grupo nuevo.
    ...(targetGroupId ? { p_target_group_id: targetGroupId } : {}),
  });
  if (error) {
    const message = REVIEW_ERRORS[error.message];
    if (message) return fail(error.message === "ALREADY_REVIEWED" ? "CONFLICT" : "VALIDATION", message);
    console.error(JSON.stringify({ level: "error", event: "open_rsvp_review_failed", code: error.code }));
    return fail("INTERNAL", "No pudimos guardar la revisión. Inténtalo de nuevo.");
  }

  revalidatePath(`/app/${access.organization.id}/events/${access.event.id}`, "layout");
  const result = z.object({ status: z.string(), groupId: z.uuid().optional() }).safeParse(data);
  const groupId = result.success ? (result.data.groupId ?? null) : null;
  return ok(
    { groupId },
    decision === "reject" ? "Respuesta rechazada." : targetGroupId ? "Respuesta agregada al grupo." : "Se creó un grupo con la respuesta.",
  );
}
