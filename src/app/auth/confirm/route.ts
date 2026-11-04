import { type EmailOtpType } from "@supabase/supabase-js";
import { type NextRequest, NextResponse } from "next/server";
import { ROUTES, safeNextPath } from "@/lib/auth/redirects";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const OTP_TYPES: readonly EmailOtpType[] = [
  "signup",
  "invite",
  "magiclink",
  "recovery",
  "email_change",
  "email",
];

function isOtpType(value: string | null): value is EmailOtpType {
  return value !== null && (OTP_TYPES as readonly string[]).includes(value);
}

/**
 * Destino de los enlaces de correo de Supabase Auth (confirmación de cuenta y
 * recuperación de contraseña). Admite:
 * - `token_hash` + `type` (plantillas recomendadas; funciona en cualquier dispositivo).
 * - `code` (flujo PKCE por defecto; requiere el mismo navegador que inició el flujo).
 */
export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type");
  const code = searchParams.get("code");
  const next = safeNextPath(searchParams.get("next"));

  const redirectTo = (path: string) => {
    const response = NextResponse.redirect(new URL(path, request.url));
    response.headers.set("Cache-Control", "private, no-store");
    return response;
  };

  try {
    const supabase = await createSupabaseServerClient();
    if (tokenHash && isOtpType(type)) {
      const { error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });
      if (!error) {
        return redirectTo(type === "recovery" ? ROUTES.resetPassword : next);
      }
    } else if (code) {
      const { error } = await supabase.auth.exchangeCodeForSession(code);
      if (!error) return redirectTo(next);
    }
  } catch (error) {
    console.error(
      JSON.stringify({
        level: "error",
        event: "auth_confirm_failed",
        message: error instanceof Error ? error.message : String(error),
      }),
    );
  }

  // Enlace inválido, expirado o ya usado.
  return redirectTo(`${ROUTES.login}?link=invalid`);
}
