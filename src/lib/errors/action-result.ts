/**
 * Resultado tipado de las Server Actions (ADR-010).
 * Los errores esperados se DEVUELVEN (no se lanzan) para mostrarlos en el formulario.
 */
export type ActionErrorCode =
  | "VALIDATION"
  | "UNAUTHENTICATED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "CONFLICT"
  | "RATE_LIMITED"
  | "INVALID_CREDENTIALS"
  | "EMAIL_NOT_CONFIRMED"
  | "WEAK_PASSWORD"
  | "CONFIGURATION"
  | "SERVICE_UNAVAILABLE"
  | "INTERNAL";

export type FieldErrors = Record<string, string[] | undefined>;

export type ActionError = {
  code: ActionErrorCode;
  message: string;
  fieldErrors?: FieldErrors;
};

export type ActionResult<T = undefined> =
  | { ok: true; data: T; message?: string }
  | { ok: false; error: ActionError };

/** Estado inicial de `useActionState` antes del primer envío. */
export type FormState<T = undefined> = ActionResult<T> | null;

export function ok<T = undefined>(data?: T, message?: string): ActionResult<T> {
  return { ok: true, data: data as T, message };
}

export function fail(
  code: ActionErrorCode,
  message: string,
  fieldErrors?: FieldErrors,
): { ok: false; error: ActionError } {
  return { ok: false, error: { code, message, fieldErrors } };
}
