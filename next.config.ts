import type { NextConfig } from "next";
import { buildCsp } from "./src/lib/security/csp";

const csp = (frameAncestors: "'none'" | "'self'") =>
  buildCsp({
    supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL,
    isDev: process.env.NODE_ENV === "development",
    frameAncestors,
  });

/**
 * Cabeceras de seguridad base (docs/architecture/security-model.md §9).
 * HSTS se agregará cuando el dominio definitivo funcione con HTTPS.
 */
const securityHeaders = [
  { key: "Content-Security-Policy", value: csp("'none'") },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "DENY" },
  {
    key: "Permissions-Policy",
    // Cámara solo para el propio sitio: registro de entrada (ADR-039). Se define por
    // documento y el panel navega sin recargar, así que abarca todo el panel.
    value: "camera=(self), microphone=(), geolocation=()",
  },
];
const noCamera = { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" };

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  poweredByHeader: false,
  // ADR-020 (única excepción): importación CSV de hasta 1 MB por Server Action;
  // el límite por defecto (1 MB) incluye el multipart y no alcanzaría.
  experimental: {
    serverActions: { bodySizeLimit: "2mb" },
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      // Vista previa del borrador: solo el propio panel puede incrustarla (editor).
      {
        source: "/preview/:path*",
        headers: [
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Content-Security-Policy", value: csp("'self'") },
        ],
      },
      // Enlaces personales: el token no debe filtrarse por Referer (ADR-012).
      {
        source: "/i/:path*",
        headers: [{ key: "Referrer-Policy", value: "no-referrer" }, noCamera],
      },
      { source: "/e/:path*", headers: [noCamera] },
    ];
  },
};

export default nextConfig;
