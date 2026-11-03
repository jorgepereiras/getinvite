import { type NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/proxy";

/**
 * Next.js 16 Proxy (antes Middleware). Solo refresca la sesión y hace la
 * redirección optimista de rutas protegidas; NO es la barrera de autorización
 * (ADR-002): cada Server Action / función del DAL verifica la sesión y RLS protege los datos.
 */
export async function proxy(request: NextRequest) {
  return updateSession(request);
}

export const config = {
  matcher: [
    /*
     * Excluye: estáticos de Next, optimizador de imágenes, archivos con extensión
     * (favicon, imágenes, robots.txt…) y las invitaciones públicas /e y /i, que no
     * usan la sesión del organizador y deben ser lo más rápidas posible.
     */
    "/((?!_next/static|_next/image|e/|i/|.*\\.(?:ico|png|jpg|jpeg|gif|webp|svg|txt|xml)$).*)",
  ],
};
