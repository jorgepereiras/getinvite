"use server";

import { type ActionResult, fail, ok } from "@/lib/errors/action-result";
import { clientIp } from "@/lib/http/client-ip";
import { rpcCheckRateLimit, rpcSubmitGroupRsvp } from "@/lib/supabase/public-rpc";
import { getGroupInvitation, TOKEN_PATTERN } from "./group";
import { passQrDataUrl } from "./pass";
import { guestRsvpSchema, RSVP_ERRORS, type RsvpResult, rsvpSummarySchema } from "./rsvp-schema";

/**
 * Confirmación del invitado desde su enlace (F-11). Defensa en capas:
 * 1. zod + campo trampa; 2. límite de frecuencia por IP y por enlace (HMAC);
 * 3. la base valida token, evento publicado, fecha límite, pertenencia y
 *    capacidad, y deduplica reintentos por `submissionId`.
 */
const LIMITS = {
  perLink: { max: 10, windowSeconds: 600 },
  perIp: { max: 40, windowSeconds: 600 },
};

export async function submitGuestRsvp(token: string, input: unknown): Promise<ActionResult<RsvpResult>> {
  if (!TOKEN_PATTERN.test(token)) return fail("NOT_FOUND", RSVP_ERRORS.NOT_FOUND!);
  const parsed = guestRsvpSchema.safeParse(input);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return fail("VALIDATION", issue?.message && issue.code === "custom" ? issue.message : RSVP_ERRORS.INVALID_PAYLOAD!);
  }
  // Campo trampa: los bots lo llenan; se responde igual que un error genérico.
  if (parsed.data.website) return fail("VALIDATION", RSVP_ERRORS.INVALID_PAYLOAD!);

  const ip = await clientIp();
  const [linkOk, ipOk] = await Promise.all([
    rpcCheckRateLimit("rsvp-link", [ip, token], LIMITS.perLink),
    rpcCheckRateLimit("rsvp-ip", [ip], LIMITS.perIp),
  ]);
  if (!linkOk || !ipOk) {
    return fail("RATE_LIMITED", "Recibimos demasiados intentos. Espera unos minutos y vuelve a intentarlo.");
  }

  const { responses, companions, message, submissionId } = parsed.data;
  try {
    const data = await rpcSubmitGroupRsvp(token, { responses, companions, message }, submissionId);
    const summary = rsvpSummarySchema.parse(data);
    return ok({ ...summary, passQr: summary.attending > 0 ? await loadPassQr(token) : null }, "¡Gracias! Tu respuesta quedó registrada.");
  } catch (error) {
    const code = typeof error === "object" && error && "message" in error ? String((error as { message: unknown }).message) : "";
    const message = RSVP_ERRORS[code];
    if (message) return fail(code === "RSVP_CLOSED" ? "CONFLICT" : code === "NOT_FOUND" ? "NOT_FOUND" : "VALIDATION", message);
    console.error(JSON.stringify({ level: "error", event: "rsvp_submit_failed", code: (error as { code?: string })?.code }));
    return fail("INTERNAL", "No pudimos registrar tu respuesta. Inténtalo de nuevo en un momento.");
  }
}

/** La respuesta ya quedó guardada: si el pase falla, aparecerá al volver a abrir el enlace. */
async function loadPassQr(token: string): Promise<string | null> {
  try {
    const invitation = await getGroupInvitation(token);
    return invitation.status === "ok" && invitation.passToken ? await passQrDataUrl(invitation.passToken) : null;
  } catch {
    return null;
  }
}
