import { z } from "@/lib/validation";

/**
 * Variables de entorno PÚBLICAS (isomórfico: servidor y navegador).
 * docs/architecture/environment.md §3 · docs/architecture/supabase-setup.md
 *
 * Importante: Next.js solo incrusta en el navegador las variables NEXT_PUBLIC_*
 * leídas con acceso literal (`process.env.NOMBRE`), por eso no se itera process.env.
 *
 * Las variables de servidor (SUPABASE_SECRET_KEY, etc.) vivirán en un módulo
 * `server-only` aparte cuando una funcionalidad las necesite.
 */

const DEFAULT_SITE_URL = "http://localhost:3000";

const siteUrlSchema = z.url({ protocol: /^https?$/ });

function readSiteUrl(): URL {
  const raw = process.env.NEXT_PUBLIC_SITE_URL || DEFAULT_SITE_URL;
  const parsed = siteUrlSchema.safeParse(raw);
  if (!parsed.success) {
    throw new Error(
      `NEXT_PUBLIC_SITE_URL no es una URL válida: "${raw}". Revisa tu .env.local.`,
    );
  }
  return new URL(parsed.data);
}

export const publicEnv = {
  siteUrl: readSiteUrl(),
} as const;

// ---------------------------------------------------------------------------
// Supabase (configuración pública)
// ---------------------------------------------------------------------------

/** Decodifica el payload de un JWT sin verificarlo (solo para detectar claves de servidor). */
function jwtRole(token: string): string | undefined {
  const payload = token.split(".")[1];
  if (!payload) return undefined;
  try {
    const json = atob(payload.replace(/-/g, "+").replace(/_/g, "/"));
    const role: unknown = JSON.parse(json)?.role;
    return typeof role === "string" ? role : undefined;
  } catch {
    return undefined;
  }
}

const supabasePublicSchema = z.object({
  url: z
    .url({ protocol: /^https?$/, error: "debe ser una URL http(s) válida" })
    .refine(
      (value) => {
        const { protocol, hostname } = new URL(value);
        return (
          protocol === "https:" ||
          hostname === "localhost" ||
          hostname === "127.0.0.1"
        );
      },
      { error: "debe usar https (http solo para localhost)" },
    ),
  publishableKey: z
    .string({ error: "falta el valor" })
    .trim()
    .min(1, { error: "falta el valor" })
    // Defensa: nunca permitir una clave de servidor en una variable pública.
    .refine((key) => !key.startsWith("sb_secret_"), {
      error: "contiene una clave SECRETA; usa la clave publishable",
    })
    .refine((key) => jwtRole(key) !== "service_role", {
      error: "contiene la clave service_role; usa la clave publishable",
    })
    .refine(
      (key) => key.startsWith("sb_publishable_") || jwtRole(key) === "anon",
      { error: "no parece una clave publishable (sb_publishable_…)" },
    ),
});

export type SupabasePublicConfig = z.infer<typeof supabasePublicSchema>;

/** Error de configuración: se muestra al desarrollador, nunca contiene valores secretos. */
export class SupabaseConfigError extends Error {
  readonly issues: string[];

  constructor(issues: string[]) {
    super(
      `Configuración de Supabase incompleta o inválida: ${issues.join("; ")}. ` +
        "Revisa .env.local (docs/architecture/supabase-setup.md).",
    );
    this.name = "SupabaseConfigError";
    this.issues = issues;
  }
}

const VARIABLE_NAMES: Record<keyof SupabasePublicConfig, string> = {
  url: "NEXT_PUBLIC_SUPABASE_URL",
  publishableKey: "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
};

export type SupabaseConfigResult =
  | { ok: true; config: SupabasePublicConfig }
  | { ok: false; issues: string[] };

/**
 * Lee y valida la configuración pública de Supabase sin lanzar excepciones.
 * Se evalúa de forma perezosa: la app (p. ej. la página inicial) funciona aunque
 * Supabase aún no esté configurado.
 */
export function readSupabasePublicConfig(): SupabaseConfigResult {
  const parsed = supabasePublicSchema.safeParse({
    url: process.env.NEXT_PUBLIC_SUPABASE_URL || undefined,
    publishableKey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || undefined,
  });
  if (parsed.success) return { ok: true, config: parsed.data };

  const issues = parsed.error.issues.map((issue) => {
    const field = issue.path[0] as keyof SupabasePublicConfig | undefined;
    const name = field ? VARIABLE_NAMES[field] : "Supabase";
    const missing = issue.code === "invalid_type" ? "falta el valor" : issue.message;
    return `${name}: ${missing}`;
  });
  return { ok: false, issues };
}

/** Igual que `readSupabasePublicConfig`, pero lanza `SupabaseConfigError` si falta algo. */
export function getSupabasePublicConfig(): SupabasePublicConfig {
  const result = readSupabasePublicConfig();
  if (!result.ok) throw new SupabaseConfigError(result.issues);
  return result.config;
}
