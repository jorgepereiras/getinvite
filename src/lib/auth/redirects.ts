/**
 * Rutas de navegación de autenticación y saneamiento del parámetro `next`.
 * Evita redirecciones abiertas: solo se aceptan rutas internas conocidas.
 */
export const ROUTES = {
  home: "/",
  login: "/login",
  signup: "/signup",
  verifyEmail: "/verify-email",
  forgotPassword: "/forgot-password",
  resetPassword: "/reset-password",
  app: "/app",
  onboarding: "/app/onboarding",
  account: "/app/account",
} as const;

const ALLOWED_NEXT_PREFIXES = ["/app", "/admin", ROUTES.resetPassword];

/**
 * Devuelve una ruta interna segura a partir de un valor no confiable.
 * Rechaza URLs absolutas, rutas protocol-relative (`//`), barras invertidas,
 * caracteres de control y rutas fuera de los prefijos permitidos.
 */
export function safeNextPath(raw: unknown, fallback: string = ROUTES.app): string {
  if (typeof raw !== "string" || raw.length === 0 || raw.length > 512) return fallback;
  if (!raw.startsWith("/") || raw.startsWith("//") || raw.includes("\\")) return fallback;
  // Caracteres de control: prevenir divisiones de cabecera o rutas engañosas.
  for (let i = 0; i < raw.length; i += 1) {
    const code = raw.charCodeAt(i);
    if (code < 0x20 || code === 0x7f) return fallback;
  }

  let url: URL;
  try {
    url = new URL(raw, "http://internal.invalid");
  } catch {
    return fallback;
  }
  if (url.origin !== "http://internal.invalid") return fallback;

  const allowed = ALLOWED_NEXT_PREFIXES.some(
    (prefix) => url.pathname === prefix || url.pathname.startsWith(`${prefix}/`),
  );
  return allowed ? `${url.pathname}${url.search}` : fallback;
}

/** Ruta de inicio de sesión que vuelve a `next` tras autenticarse. */
export function loginPath(next?: string): string {
  const safe = safeNextPath(next, "");
  return safe ? `${ROUTES.login}?next=${encodeURIComponent(safe)}` : ROUTES.login;
}
