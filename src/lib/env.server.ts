import "server-only";
import { z } from "zod";

/**
 * Variables de entorno SOLO de servidor (environment.md §3).
 * Nunca llevan el prefijo NEXT_PUBLIC_ y este módulo no puede llegar al navegador.
 */

const secretKeySchema = z
  .string({ error: "falta el valor" })
  .trim()
  .min(1, { error: "falta el valor" })
  .refine((key) => key.startsWith("sb_secret_") || key.split(".").length === 3, {
    error: "no parece una clave secreta de Supabase (sb_secret_…)",
  });

export class ServerConfigError extends Error {
  constructor(variable: string, issue: string) {
    super(`${variable}: ${issue}. Revisa la configuración del servidor.`);
    this.name = "ServerConfigError";
  }
}

/** Clave secreta de Supabase (uso exclusivo de src/lib/supabase/public-rpc.ts). */
export function getSupabaseSecretKey(): string {
  const parsed = secretKeySchema.safeParse(process.env.SUPABASE_SECRET_KEY || undefined);
  if (!parsed.success) {
    throw new ServerConfigError("SUPABASE_SECRET_KEY", parsed.error.issues[0]?.message ?? "inválida");
  }
  return parsed.data;
}

const ipHashSecretSchema = z
  .string({ error: "falta el valor" })
  .trim()
  .min(32, { error: "debe tener al menos 32 caracteres aleatorios" });

/** Secreto HMAC para las claves del límite de frecuencia (ADR-015): nunca se guardan IPs en claro. */
export function getIpHashSecret(): string {
  const parsed = ipHashSecretSchema.safeParse(process.env.IP_HASH_SECRET || undefined);
  if (!parsed.success) {
    throw new ServerConfigError("IP_HASH_SECRET", parsed.error.issues[0]?.message ?? "inválido");
  }
  return parsed.data;
}
