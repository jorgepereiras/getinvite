import "server-only";
import { createClient } from "@supabase/supabase-js";
import { getSupabasePublicConfig } from "@/lib/env";
import { getSupabaseSecretKey } from "@/lib/env.server";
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
