import "server-only";
import { createHmac } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { getSupabasePublicConfig } from "@/lib/env";
import { getIpHashSecret, getSupabaseSecretKey } from "@/lib/env.server";
import { type Database } from "./database.types";

/**
 * Cliente con la clave SECRETA para la superficie pública (ADR-005).
 *
 * Reglas (ver docs/architecture/security-model.md §4):
 * - Solo se importa desde src/features/public-invitation/ (regla de ESLint).
 * - Solo expone funciones tipadas que llaman a RPC públicas acotadas
 *   (SECURITY DEFINER con lista blanca de campos). NUNCA `.from(tabla)`.
 * - Sin sesión ni cookies: no actúa en nombre de ningún usuario.
 */
function client() {
  const { url } = getSupabasePublicConfig();
  return createClient<Database>(url, getSupabaseSecretKey(), {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}

/** JSON de la invitación publicada por slug (null si no está disponible). */
export async function rpcGetPublicInvitation(slug: string): Promise<unknown> {
  const { data, error } = await client().rpc("get_public_invitation", { p_slug: slug });
  if (error) throw error;
  return data;
}

/** Datos del enlace personal de un grupo (null si no es válido o no está disponible). */
export async function rpcGetGroupInvitation(token: string): Promise<unknown> {
  const { data, error } = await client().rpc("get_group_invitation", { p_token: token });
  if (error) throw error;
  return data;
}

/** Registra una apertura del enlace personal (RN-71). Nunca rompe la página. */
export async function rpcRegisterInvitationOpen(token: string): Promise<void> {
  const { error } = await client().rpc("register_invitation_open", { p_token: token });
  if (error) console.error(JSON.stringify({ level: "warn", event: "register_open_failed", code: error.code }));
}

/** Confirmación del invitado (validaciones y transacción en la base). Lanza el error de PostgREST. */
export async function rpcSubmitGroupRsvp(token: string, payload: unknown, submissionId: string): Promise<unknown> {
  const { data, error } = await client().rpc("submit_group_rsvp", {
    p_token: token,
    p_payload: payload as never,
    p_submission_id: submissionId,
  });
  if (error) throw error;
  return data;
}

/**
 * Límite de frecuencia (ADR-015). La clave es un HMAC de las partes (IP,
 * token…) con IP_HASH_SECRET: la base nunca ve la IP en claro.
 * Devuelve true si la petición está dentro del límite. Si el servicio falla,
 * permite la petición (las validaciones de la base siguen aplicando).
 */
export async function rpcCheckRateLimit(
  purpose: string,
  parts: string[],
  limit: { max: number; windowSeconds: number },
): Promise<boolean> {
  const key = `${purpose}:${createHmac("sha256", getIpHashSecret()).update(parts.join("|")).digest("base64url")}`;
  const { data, error } = await client().rpc("check_rate_limit", {
    p_key: key,
    p_max: limit.max,
    p_window_seconds: limit.windowSeconds,
  });
  if (error) {
    console.error(JSON.stringify({ level: "error", event: "rate_limit_failed", code: error.code }));
    return true;
  }
  return data === true;
}

/** Solicitud de la confirmación abierta (F-13): queda "por revisar". Lanza el error de PostgREST. */
export async function rpcSubmitOpenRsvp(slug: string, payload: unknown, submissionId: string): Promise<unknown> {
  const { data, error } = await client().rpc("submit_open_rsvp", {
    p_slug: slug,
    p_payload: payload as never,
    p_submission_id: submissionId,
  });
  if (error) throw error;
  return data;
}
