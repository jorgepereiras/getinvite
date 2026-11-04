import type { MetadataRoute } from "next";

/**
 * Ni el panel ni las invitaciones deben indexarse (S-10, security-model.md §8).
 * Las páginas de invitación además declararán `noindex` en sus metadatos.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      disallow: ["/app", "/operator", "/e/", "/i/", "/auth/", "/api/", "/dev/", "/preview/"],
    },
  };
}
