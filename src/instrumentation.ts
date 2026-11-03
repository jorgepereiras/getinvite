import { type Instrumentation } from "next";
import { errorDigest } from "@/lib/errors/digest";

/**
 * Registro centralizado de errores del servidor (ADR-010).
 *
 * Privacidad: se registra el PATRÓN de ruta (`/i/[token]`), nunca la ruta real,
 * para no escribir tokens de invitación en los logs; tampoco cabeceras ni cuerpos.
 * Los logs se leen desde el panel del hosting (ADR-025). Un proveedor externo de
 * observabilidad queda fuera del MVP.
 */
export const onRequestError: Instrumentation.onRequestError = async (
  error,
  request,
  context,
) => {
  console.error(
    JSON.stringify({
      level: "error",
      event: "request_error",
      message: error instanceof Error ? error.message : String(error),
      digest: errorDigest(error),
      method: request.method,
      route: context.routePath,
      routeType: context.routeType,
      timestamp: new Date().toISOString(),
    }),
  );
};
