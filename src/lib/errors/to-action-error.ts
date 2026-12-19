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
  // Eventos (trigger events_before_write y relacionados)
  PUBLISH_REQUIREMENTS: {
    code: "CONFLICT",
    message: "Aún faltan requisitos para publicar.",
  },
  SLUG_LOCKED: {
    code: "CONFLICT",
    message: "El enlace no puede cambiar después de publicar.",
  },
  INVALID_STATUS_TRANSITION: {
    code: "CONFLICT",
    message: "Esa acción no está disponible en el estado actual del evento.",
  },
  TEMPLATE_NOT_COMPATIBLE: {
    code: "VALIDATION",
    message: "Ese diseño no está disponible para este tipo de evento.",
  },
  INVALID_TIMEZONE: { code: "VALIDATION", message: "Zona horaria no válida." },
  IMMUTABLE_FIELD: {
    code: "FORBIDDEN",
    message: "Ese dato no se puede modificar.",
  },
  MAX_ROWS_EXCEEDED: {
    code: "CONFLICT",
    message: "Llegaste al máximo permitido para este evento.",
  },
  NOT_FOUND: { code: "NOT_FOUND", message: "No encontramos ese elemento." },
  INVALID_PAYLOAD: { code: "VALIDATION", message: "Los datos enviados no son válidos." },
  // Invitados (0004 capacidad, 0016 nombres y movimientos)
  DUPLICATE_GUEST_NAME: {
    code: "VALIDATION",
    message: "Ya hay alguien con ese nombre en este grupo. Si son dos personas, distínguelas (p. ej. “(hijo)”).",
    fieldErrors: { fullName: ["Ya está en este grupo."] },
  },
  NAMED_EXCEEDS_PASSES: {
    code: "CONFLICT",
    message: "El grupo ya no tiene pases libres. Aumenta sus pases primero.",
  },
  PASSES_BELOW_ASSIGNED: {
    code: "VALIDATION",
    message: "No puedes asignar menos pases que invitados registrados o confirmados en el grupo.",
    fieldErrors: { passes: ["Es menor que los invitados del grupo."] },
  },
  PASSES_EXCEEDED: {
    code: "CONFLICT",
    message: "Habría más personas confirmadas que pases en el grupo.",
  },
  EVENT_PASSES_LIMIT: {
    code: "CONFLICT",
    message: "El evento llegó al máximo de 1000 pases.",
    fieldErrors: { passes: ["Supera el máximo de 1000 pases del evento."] },
  },
  INVALID_MOVE: { code: "VALIDATION", message: "Solo se pueden mover invitados registrados por los organizadores." },
  // Confirmación de asistencia (0019)
  CHECK_IN_FULL: { code: "CONFLICT", message: "No quedan pases para tantas personas. Puede que alguien ya registrara a parte del grupo." },
  RSVP_INCOMPLETE: { code: "VALIDATION", message: "Indica la respuesta de cada integrante del grupo." },
  RSVP_CLOSED: { code: "CONFLICT", message: "El periodo de confirmación terminó." },
  RSVP_DISABLED: { code: "CONFLICT", message: "Esta invitación no recibe confirmaciones en línea." },
};

/** Restricciones nombradas (CHECK/UNIQUE) con mensaje y campo asociado. */
const CONSTRAINT_ERRORS: Record<string, { message: string; field?: string }> = {
  events_slug_key: { message: "Ese enlace ya está en uso. Prueba con otro.", field: "slug" },
  events_rsvp_deadline_before_start: {
    message: "La fecha límite debe ser anterior al inicio del evento.",
    field: "deadlineDate",
  },
  guests_one_primary_per_group: { message: "El grupo ya tiene un invitado principal." },
};

const GENERIC_ERROR: ActionError = {
  code: "INTERNAL",
  message: "Ocurrió un error inesperado. Intenta de nuevo en un momento.",
};

type PostgrestLikeError = { code?: string; message?: string; details?: string | null };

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
  if (isPostgrestError(error) && (error.code === "23505" || error.code === "23514")) {
    const constraint = Object.keys(CONSTRAINT_ERRORS).find((name) =>
      `${error.message} ${error.details ?? ""}`.includes(name),
    );
    const mapped = constraint ? CONSTRAINT_ERRORS[constraint] : undefined;
    if (mapped) {
      return fail(
        error.code === "23505" ? "CONFLICT" : "VALIDATION",
        mapped.message,
        mapped.field ? { [mapped.field]: [mapped.message] } : undefined,
      );
    }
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
