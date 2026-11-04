import "server-only";
import { connection } from "next/server";
import { cache } from "react";
import { getEventAccess } from "@/features/events/data/queries";
import { requireUser } from "@/lib/auth/session";
import { getSupabasePublicConfig } from "@/lib/env";
import { rpcGetPublicInvitation } from "@/lib/supabase/public-rpc";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { buildInvitationModel, type InvitationModel } from "@/templates/schema/invitation";

/**
 * Lectura de invitaciones para renderizar (ADR-005, ADR-016: sin caché de datos;
 * cada petición lee la versión vigente).
 */

export type PublicInvitationResult =
  | { status: "ok"; model: InvitationModel; requestTime: number }
  | { status: "paused" }
  | { status: "not_found" };

const SLUG = /^[a-z0-9][a-z0-9-]{1,58}[a-z0-9]$/;

function logIssues(context: string, model: InvitationModel) {
  if (model.issues.length === 0) return;
  console.warn(
    JSON.stringify({ level: "warn", event: "invitation_config_issues", context, issues: model.issues }),
  );
}

/** Invitación publicada por slug. Memorizada por petición (página + metadatos + imagen OG). */
export const getPublicInvitation = cache(async (rawSlug: string): Promise<PublicInvitationResult> => {
  await connection();
  const slug = rawSlug.toLowerCase();
  if (!SLUG.test(slug)) return { status: "not_found" };

  const data = await rpcGetPublicInvitation(slug);
  if (data === null || data === undefined) return { status: "not_found" };
  if (typeof data === "object" && "unavailable" in data) return { status: "paused" };

  try {
    const model = buildInvitationModel(data);
    logIssues(`public:${slug}`, model);
    // Hora de la petición (tras connection()): estados que dependen del tiempo.
    return { status: "ok", model, requestTime: Date.now() };
  } catch (error) {
    // Estructura general inválida: se registra y se trata como no disponible.
    console.error(
      JSON.stringify({
        level: "error",
        event: "invitation_payload_invalid",
        slug,
        message: error instanceof Error ? error.message.slice(0, 300) : String(error),
      }),
    );
    return { status: "not_found" };
  }
});

/**
 * Vista previa para miembros del evento (cualquier estado). La RPC verifica
 * `can_read_event` con la sesión; aquí además se verifica la organización de la URL.
 */
export async function getInvitationPreview(
  organizationId: string,
  eventId: string,
): Promise<{ model: InvitationModel; payload: unknown; requestTime: number } | null> {
  await requireUser(`/preview/${organizationId}/${eventId}`);
  const access = await getEventAccess(organizationId, eventId);
  if (!access) return null;
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("get_invitation_preview", { p_event_id: access.event.id });
  if (error) throw error;
  const model = buildInvitationModel(data);
  logIssues(`preview:${access.event.id}`, model);
  return { model, payload: data, requestTime: Date.now() };
}

/** Base pública del bucket de imágenes (event-media). */
export function mediaBaseUrl(): string {
  const { url } = getSupabasePublicConfig();
  return new URL("/storage/v1/object/public/event-media/", url).toString();
}
