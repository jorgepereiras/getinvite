import { createBrowserClient } from "@supabase/ssr";
import { getSupabasePublicConfig } from "@/lib/env";
import { type Database } from "./database.types";

/**
 * Cliente Supabase para Client Components.
 *
 * Uso restringido (docs/architecture/overview.md §5): subida directa de imágenes
 * a Storage y eventos de sesión. Las consultas de negocio se hacen en el servidor.
 * Solo usa la clave publishable; `createBrowserClient` devuelve una instancia
 * única por pestaña y guarda la sesión en cookies compartidas con el servidor.
 *
 * Lanza `SupabaseConfigError` si faltan variables de entorno.
 */
export function createSupabaseBrowserClient() {
  const { url, publishableKey } = getSupabasePublicConfig();
  return createBrowserClient<Database>(url, publishableKey);
}
