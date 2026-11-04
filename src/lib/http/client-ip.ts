import "server-only";
import { headers } from "next/headers";

/**
 * IP del cliente para el límite de frecuencia (nunca se guarda en claro: se
 * convierte en HMAC antes de llegar a la base). Detrás del proxy del hosting se
 * usa el primer valor de X-Forwarded-For.
 */
export async function clientIp(): Promise<string> {
  const list = await headers();
  const forwarded = list.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || list.get("x-real-ip")?.trim() || "unknown";
}
