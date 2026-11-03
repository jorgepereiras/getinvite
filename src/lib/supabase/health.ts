import "server-only";
import { readSupabasePublicConfig } from "@/lib/env";

/**
 * Diagnóstico de conexión con Supabase (manejo explícito de errores de conexión).
 *
 * Usa el endpoint público de salud de Auth (`/auth/v1/health`) con la clave
 * publishable: valida a la vez que la URL responde y que la clave es aceptada,
 * sin depender de tablas (el rol `anon` no tiene acceso a datos, ADR-005).
 */
export type SupabaseConnectionStatus =
  | { status: "not_configured"; issues: string[] }
  | { status: "ok"; latencyMs: number }
  | { status: "invalid_key"; httpStatus: number }
  | { status: "paused_or_unavailable"; httpStatus: number }
  | { status: "unexpected_response"; httpStatus: number }
  | { status: "timeout"; timeoutMs: number }
  | { status: "unreachable"; reason: string };

const TIMEOUT_MS = 5000;

export async function checkSupabaseConnection(): Promise<SupabaseConnectionStatus> {
  const configResult = readSupabasePublicConfig();
  if (!configResult.ok) {
    return { status: "not_configured", issues: configResult.issues };
  }
  const { url, publishableKey } = configResult.config;

  const startedAt = performance.now();
  try {
    const response = await fetch(new URL("/auth/v1/health", url), {
      headers: { apikey: publishableKey },
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const latencyMs = Math.round(performance.now() - startedAt);

    if (response.ok) return { status: "ok", latencyMs };
    if (response.status === 401 || response.status === 403) {
      return { status: "invalid_key", httpStatus: response.status };
    }
    // 503/540/5xx: proyecto pausado (plan Free) o servicio no disponible.
    if (response.status >= 500) {
      return { status: "paused_or_unavailable", httpStatus: response.status };
    }
    return { status: "unexpected_response", httpStatus: response.status };
  } catch (error) {
    if (error instanceof DOMException && error.name === "TimeoutError") {
      return { status: "timeout", timeoutMs: TIMEOUT_MS };
    }
    // DNS, TLS o red: no exponer detalles internos más allá del tipo de error.
    const reason =
      error instanceof Error && error.cause instanceof Error
        ? error.cause.message
        : error instanceof Error
          ? error.message
          : "error de red";
    return { status: "unreachable", reason };
  }
}

/** Mensaje en español para cada estado (diagnóstico y logs). */
export function describeConnectionStatus(status: SupabaseConnectionStatus): string {
  switch (status.status) {
    case "not_configured":
      return `Falta configuración: ${status.issues.join("; ")}`;
    case "ok":
      return `Conectado (${status.latencyMs} ms)`;
    case "invalid_key":
      return `Supabase rechazó la clave publishable (HTTP ${status.httpStatus}). Revisa NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY.`;
    case "paused_or_unavailable":
      return `El proyecto no está disponible (HTTP ${status.httpStatus}). Si es plan Free, puede estar pausado: reactívalo desde el panel de Supabase.`;
    case "unexpected_response":
      return `Respuesta inesperada de Supabase (HTTP ${status.httpStatus}). Revisa NEXT_PUBLIC_SUPABASE_URL.`;
    case "timeout":
      return `Supabase no respondió en ${status.timeoutMs / 1000} s.`;
    case "unreachable":
      return `No se pudo contactar a Supabase (${status.reason}). Revisa la URL y tu conexión.`;
  }
}
