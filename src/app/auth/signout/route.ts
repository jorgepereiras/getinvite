import { type NextRequest, NextResponse } from "next/server";
import { ROUTES } from "@/lib/auth/redirects";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * Cierre de sesión solo por POST (security-model.md §6): un enlace GET de un
 * tercero no puede cerrar la sesión. Next valida el Origin de formularios POST
 * de la propia app; aquí se comprueba explícitamente que sea el mismo origen.
 */
export async function POST(request: NextRequest) {
  const origin = request.headers.get("origin");
  if (origin && origin !== request.nextUrl.origin) {
    return new NextResponse(null, { status: 403 });
  }

  try {
    const supabase = await createSupabaseServerClient();
    await supabase.auth.signOut({ scope: "local" });
  } catch (error) {
    console.error(
      JSON.stringify({
        level: "error",
        event: "sign_out_failed",
        message: error instanceof Error ? error.message : String(error),
      }),
    );
  }

  const response = NextResponse.redirect(new URL(`${ROUTES.login}?signedOut=1`, request.url), {
    status: 303,
  });
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}
