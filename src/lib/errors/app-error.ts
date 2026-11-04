import { type ActionErrorCode } from "./action-result";

/**
 * Error esperado lanzado desde la capa de acceso a datos (DAL).
 * `toActionError` lo convierte en un `ActionResult` con un mensaje para el usuario.
 */
export class AppError extends Error {
  readonly code: ActionErrorCode;

  constructor(code: ActionErrorCode, message: string) {
    super(message);
    this.name = "AppError";
    this.code = code;
  }
}
