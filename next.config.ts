import type { NextConfig } from "next";

/**
 * Cabeceras de seguridad base (docs/architecture/security-model.md §9).
 * La Content-Security-Policy completa se agregará cuando se integre Supabase,
 * porque depende del dominio del proyecto y de los requisitos de scripts de Next.
 */
const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "DENY" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=()",
  },
];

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
          { key: "Content-Security-Policy", value: "frame-ancestors 'self'" },
        ],
      },
      // Enlaces personales: el token no debe filtrarse por Referer (ADR-012).
      {
        source: "/i/:path*",
        headers: [{ key: "Referrer-Policy", value: "no-referrer" }],
      },
    ];
  },
};

export default nextConfig;
