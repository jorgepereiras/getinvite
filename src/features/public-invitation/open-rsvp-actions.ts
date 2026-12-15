"use server";

import { SLUG_PATTERN } from "@/features/events/domain/slug";
import { type ActionResult, fail, ok } from "@/lib/errors/action-result";
import { clientIp } from "@/lib/http/client-ip";
import { rpcCheckRateLimit, rpcSubmitOpenRsvp } from "@/lib/supabase/public-rpc";
import { OPEN_RSVP_ERRORS, openRsvpSchema } from "./open-rsvp-schema";

/**
 * Confirmación abierta desde el enlace general (F-13, RN-62). Defensa en capas:
 * 1. zod + campo trampa; 2. límite de frecuencia por IP y por evento (HMAC);
 * 3. la base valida evento publicado, confirmación abierta activa, fecha
 *    límite, máximo de asistentes y un tope de solicitudes sin revisar;
 * 4. nada cuenta como confirmado hasta que un organizador lo aprueba (RN-60).
 * Sin captcha por ahora (decisión documentada en rsvp.md §7).
 */
const LIMITS = {
  perIp: { max: 5, windowSeconds: 600 },
  perEvent: { max: 60, windowSeconds: 600 },
};

export async function submitOpenRsvp(slug: string, input: unknown): Promise<ActionResult> {
  if (!SLUG_PATTERN.test(slug)) return fail("NOT_FOUND", OPEN_RSVP_ERRORS.NOT_FOUND!);
  const parsed = openRsvpSchema.safeParse(input);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return fail("VALIDATION", issue?.code === "custom" || issue?.code === "too_small" ? issue.message : OPEN_RSVP_ERRORS.INVALID_PAYLOAD!);
  }
  // Campo trampa: los bots lo llenan. Se responde como si se hubiera recibido
  // para no darles pistas; no se guarda nada.
  if (parsed.data.website) return ok(undefined);

  const ip = await clientIp();
  const [ipOk, eventOk] = await Promise.all([
    rpcCheckRateLimit("open-rsvp-ip", [ip, slug], LIMITS.perIp),
    rpcCheckRateLimit("open-rsvp-event", [slug], LIMITS.perEvent),
  ]);
  if (!ipOk || !eventOk) {
    return fail("RATE_LIMITED", "Recibimos demasiados intentos. Espera unos minutos y vuelve a intentarlo.");
  }

  const { submissionId, fullName, attending, attendees, companions, phone, message } = parsed.data;
  try {
    await rpcSubmitOpenRsvp(slug, { fullName, attending, attendees, companions, phone, message }, submissionId);
    return ok(undefined, "Recibimos tu respuesta; los anfitriones la revisarán.");
  } catch (error) {
    const code = typeof error === "object" && error && "message" in error ? String((error as { message: unknown }).message) : "";
    const text = OPEN_RSVP_ERRORS[code];
    if (text) return fail(code === "RSVP_CLOSED" || code === "OPEN_RSVP_LIMIT" ? "CONFLICT" : code === "NOT_FOUND" ? "NOT_FOUND" : "VALIDATION", text);
    console.error(JSON.stringify({ level: "error", event: "open_rsvp_submit_failed", code: (error as { code?: string })?.code }));
    return fail("INTERNAL", "No pudimos registrar tu respuesta. Inténtalo de nuevo en un momento.");
  }
}
