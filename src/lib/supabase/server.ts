import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { getSupabasePublicConfig } from "@/lib/env";
import { type Database } from "./database.types";

/**
 * Cliente Supabase para Server Components, Server Actions y Route Handlers.
 *
 * - Usa la clave publishable + las cookies de sesión del usuario: todas las
 *   consultas pasan por RLS con su JWT (ADR-004). Nunca usa claves secretas.
 * - Crear UNO POR PETICIÓN (no reutilizar entre peticiones): @supabase/ssr
 *   entrega las cabeceras anti-caché solo en la primera escritura de cookies.
 * - Con `cacheComponents`, leer cookies hace dinámica la petición: llamar a
 *   esta función dentro de un <Suspense> (ADR-003).
 *
 * Lanza `SupabaseConfigError` si faltan variables de entorno.
 */
export async function createSupabaseServerClient() {
  const { url, publishableKey } = getSupabasePublicConfig();
  const cookieStore = await cookies();

  return createServerClient<Database>(url, publishableKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options);
          }
        } catch {
          // Los Server Components no pueden escribir cookies. Es seguro ignorarlo:
          // src/proxy.ts refresca la sesión y escribe las cookies en cada petición.
        }
      },
    },
  });
}

export type SupabaseServerClient = Awaited<
  ReturnType<typeof createSupabaseServerClient>
>;
