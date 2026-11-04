import { createServerClient } from "@supabase/ssr";
import { type NextRequest, NextResponse } from "next/server";
import { readSupabasePublicConfig } from "@/lib/env";
import { type Database } from "./database.types";

/** Prefijos que requieren sesión (redirección optimista; la autorización real está en el DAL + RLS). */
const PROTECTED_PREFIXES = ["/app", "/operator", "/preview"];

/** Páginas solo para visitantes sin sesión: con sesión se envía al panel. */
const GUEST_ONLY_PATHS = ["/login", "/signup", "/forgot-password"];

let warnedMissingConfig = false;

/**
 * Refresca la sesión de Supabase en cada petición que pasa por src/proxy.ts
 * (ADR-002, ADR-003) y propaga las cookies al navegador y a los Server Components.
 *
 * Reglas de @supabase/ssr:
 * - Llamar a `getClaims()` inmediatamente después de crear el cliente.
 * - Devolver SIEMPRE la respuesta construida por `setAll` (o copiar sus cookies
 *   y cabeceras anti-caché si se devuelve otra, como en la redirección).
 */
export async function updateSession(request: NextRequest): Promise<NextResponse> {
  const configResult = readSupabasePublicConfig();
  if (!configResult.ok) {
    // Sin configuración la app sigue funcionando (páginas públicas); las rutas
    // que necesitan Supabase mostrarán el error de configuración.
    if (!warnedMissingConfig) {
      warnedMissingConfig = true;
      console.warn(
        `[supabase] Sesión no disponible: ${configResult.issues.join("; ")}`,
      );
    }
    return NextResponse.next({ request });
  }

  const { url, publishableKey } = configResult.config;
  let response = NextResponse.next({ request });

  const supabase = createServerClient<Database>(url, publishableKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        for (const { name, value } of cookiesToSet) {
          request.cookies.set(name, value);
        }
        response = NextResponse.next({ request });
        for (const { name, value, options } of cookiesToSet) {
          response.cookies.set(name, value, options);
        }
        for (const [key, value] of Object.entries(headers)) {
          response.headers.set(key, value);
        }
      },
    },
  });

  // No insertar código entre la creación del cliente y getClaims().
  let isAuthenticated = false;
  try {
    const { data } = await supabase.auth.getClaims();
    isAuthenticated = Boolean(data?.claims?.sub);
  } catch (error) {
    // Supabase inaccesible: no bloquear la navegación; el DAL decidirá.
    console.error(
      JSON.stringify({
        level: "error",
        event: "supabase_session_refresh_failed",
        message: error instanceof Error ? error.message : String(error),
      }),
    );
  }

  const { pathname, search } = request.nextUrl;
  const isProtected = PROTECTED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );

  if (isProtected && !isAuthenticated) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/login";
    loginUrl.search = "";
    loginUrl.searchParams.set("next", `${pathname}${search}`);
    return redirectPreservingSession(loginUrl, response);
  }

  // Solo navegaciones GET: las Server Actions (POST) de estas páginas no se interceptan.
  if (isAuthenticated && request.method === "GET" && GUEST_ONLY_PATHS.includes(pathname)) {
    const appUrl = request.nextUrl.clone();
    appUrl.pathname = "/app";
    appUrl.search = "";
    return redirectPreservingSession(appUrl, response);
  }

  return response;
}

/** Redirección que conserva las cookies de sesión y las cabeceras anti-caché de `response`. */
function redirectPreservingSession(url: URL, response: NextResponse): NextResponse {
  const redirect = NextResponse.redirect(url);
  for (const cookie of response.cookies.getAll()) {
    redirect.cookies.set(cookie);
  }
  for (const header of ["cache-control", "expires", "pragma"]) {
    const value = response.headers.get(header);
    if (value) redirect.headers.set(header, value);
  }
  return redirect;
}
