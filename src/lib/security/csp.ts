/**
 * Content-Security-Policy (docs/architecture/security-model.md §9).
 *
 * Estática, sin nonces: la app usa prerenderizado parcial (`cacheComponents`) y
 * el HTML estático se genera antes de la petición, así que no puede llevar un
 * nonce. Por eso `script-src` admite scripts en línea (los emite Next), pero
 * ningún origen externo: un script inyectado no puede cargar código de fuera ni
 * enviar datos con fetch a otro dominio.
 *
 * Sin dependencias ni alias `@/`: lo importa next.config.ts.
 */
export function buildCsp({
  supabaseUrl,
  isDev,
  frameAncestors,
}: {
  /** URL del proyecto (fotos públicas, subida de fotos y MFA desde el navegador). */
  supabaseUrl: string | undefined;
  isDev: boolean;
  frameAncestors: "'none'" | "'self'";
}): string {
  const supabase = supabaseUrl && URL.canParse(supabaseUrl) ? [new URL(supabaseUrl).origin] : [];
  const directives: Record<string, string[]> = {
    "default-src": ["'self'"],
    // React usa eval solo en desarrollo, para reconstruir las trazas de error.
    "script-src": ["'self'", "'unsafe-inline'", ...(isDev ? ["'unsafe-eval'"] : [])],
    "style-src": ["'self'", "'unsafe-inline'"],
    // data: QR de la verificación en dos pasos; blob: vista previa de fotos por subir.
    "img-src": ["'self'", "data:", "blob:", ...supabase],
    "font-src": ["'self'"],
    "connect-src": ["'self'", ...supabase],
    // Vista previa del editor y videos de la invitación (se cargan al tocarlos, ADR-037).
    "frame-src": ["'self'", "https://www.youtube-nocookie.com", "https://player.vimeo.com"],
    "object-src": ["'none'"],
    "base-uri": ["'self'"],
    "form-action": ["'self'"],
    "frame-ancestors": [frameAncestors],
  };
  return Object.entries(directives)
    .map(([name, values]) => `${name} ${values.join(" ")}`)
    .join("; ");
}
