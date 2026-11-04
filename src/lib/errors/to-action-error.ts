import { isAuthError } from "@supabase/supabase-js";
import { z } from "zod";
import { SupabaseConfigError } from "@/lib/env";
import { type ActionError, fail } from "./action-result";
import { AppError } from "./app-error";

/**
 * Mensajes para los códigos que lanzan las funciones y triggers SQL
 * (`raise exception '<CÓDIGO>' using errcode = 'P0001'`).
 */
const DATABASE_ERRORS: Record<string, ActionError> = {
  LAST_OWNER: {
    code: "CONFLICT",
    message: "La organización debe tener al menos un propietario.",
  },
  ORGANIZATION_EXISTS: {
    code: "CONFLICT",
    message: "Ya perteneces a una organización.",
  },
  INVALID_NAME: { code: "VALIDATION", message: "El nombre no es válido." },
  OWNER_REQUIRED: {
    code: "FORBIDDEN",
    message: "Solo el propietario puede realizar esta acción.",
  },
  UNAUTHENTICATED: {
    code: "UNAUTHENTICATED",
    message: "Tu sesión expiró. Vuelve a iniciar sesión.",
  },
};

const GENERIC_ERROR: ActionError = {
  code: "INTERNAL",
  message: "Ocurrió un error inesperado. Intenta de nuevo en un momento.",
};

type PostgrestLikeError = { code?: string; message?: string };

function isPostgrestError(error: unknown): error is PostgrestLikeError {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    "message" in error &&
    typeof (error as PostgrestLikeError).message === "string"
  );
}

/**
 * Traduce cualquier error a un `ActionResult` fallido con mensaje en español.
 * Los errores no esperados se registran (sin datos personales) y se ocultan al usuario.
 */
export function toActionError(error: unknown): { ok: false; error: ActionError } {
  if (error instanceof AppError) {
    return fail(error.code, error.message);
  }
  if (error instanceof z.ZodError) {
    return fail(
      "VALIDATION",
      "Revisa los campos marcados.",
      z.flattenError(error).fieldErrors,
    );
  }
  if (error instanceof SupabaseConfigError) {
    console.error(JSON.stringify({ level: "error", event: "supabase_config", issues: error.issues }));
    return fail("CONFIGURATION", "El servicio no está configurado correctamente.");
  }
  if (isAuthError(error)) {
    switch (error.code) {
      case "invalid_credentials":
        return fail("INVALID_CREDENTIALS", "Correo o contraseña incorrectos.");
      case "email_not_confirmed":
        return fail("EMAIL_NOT_CONFIRMED", "Primero confirma tu correo electrónico.");
      case "weak_password":
        return fail(
          "WEAK_PASSWORD",
          "La contraseña es demasiado débil. Usa al menos 8 caracteres con letras y números.",
          { password: ["La contraseña es demasiado débil."] },
        );
      case "same_password":
        return fail("VALIDATION", "La nueva contraseña debe ser distinta de la anterior.", {
          password: ["Debe ser distinta de la anterior."],
        });
      case "over_request_rate_limit":
      case "over_email_send_rate_limit":
        return fail("RATE_LIMITED", "Por seguridad, espera unos minutos antes de intentarlo de nuevo.");
      case "session_not_found":
      case "session_expired":
      case "refresh_token_not_found":
        return fail("UNAUTHENTICATED", "Tu sesión expiró. Vuelve a iniciar sesión.");
      default:
        break;
    }
    if (error.status === 429) {
      return fail("RATE_LIMITED", "Por seguridad, espera unos minutos antes de intentarlo de nuevo.");
    }
    if (error.status && error.status >= 500) {
      return fail("SERVICE_UNAVAILABLE", "El servicio no está disponible. Intenta más tarde.");
    }
  }
  if (isPostgrestError(error) && error.message && error.message in DATABASE_ERRORS) {
    const mapped = DATABASE_ERRORS[error.message];
    if (mapped) return { ok: false, error: mapped };
  }

  console.error(
    JSON.stringify({
      level: "error",
      event: "unexpected_action_error",
      name: error instanceof Error ? error.name : typeof error,
      code: isPostgrestError(error) ? error.code : undefined,
      message: error instanceof Error ? error.message : undefined,
    }),
  );
  return { ok: false, error: GENERIC_ERROR };
}
