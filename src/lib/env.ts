/**
 * Variables de entorno públicas usadas por la base del proyecto.
 *
 * En la iteración de Supabase este módulo se ampliará con validación por
 * esquema (zod, ADR-008) y se separará en `publicEnv` / `serverEnv`
 * (docs/architecture/environment.md §3). Por ahora solo se necesita la URL base.
 */

const DEFAULT_SITE_URL = "http://localhost:3000";

function readSiteUrl(): URL {
  const raw = process.env.NEXT_PUBLIC_SITE_URL ?? DEFAULT_SITE_URL;
  try {
    return new URL(raw);
  } catch {
    throw new Error(
      `NEXT_PUBLIC_SITE_URL no es una URL válida: "${raw}". Revisa tu .env.local.`,
    );
  }
}

export const publicEnv = {
  siteUrl: readSiteUrl(),
} as const;
