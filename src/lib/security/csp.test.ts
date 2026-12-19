import { describe, expect, it } from "vitest";
import { buildCsp } from "./csp";

const base = { supabaseUrl: "https://abc.supabase.co/", isDev: false, frameAncestors: "'none'" } as const;

describe("buildCsp", () => {
  it("permite solo el propio sitio y el proyecto de Supabase", () => {
    const csp = buildCsp(base);
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("img-src 'self' data: blob: https://abc.supabase.co;");
    expect(csp).toContain("connect-src 'self' https://abc.supabase.co;");
    expect(csp).toContain("script-src 'self' 'unsafe-inline';");
    expect(csp).toContain("frame-src 'self' https://www.youtube-nocookie.com https://player.vimeo.com;");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).not.toContain("*");
  });

  it("eval solo en desarrollo", () => {
    expect(buildCsp(base)).not.toContain("unsafe-eval");
    expect(buildCsp({ ...base, isDev: true })).toContain("'unsafe-eval'");
  });

  it("sin URL de Supabase (o inválida) sigue siendo una política válida", () => {
    for (const supabaseUrl of [undefined, "", "no-es-url"]) {
      expect(buildCsp({ ...base, supabaseUrl })).toContain("connect-src 'self';");
    }
  });

  it("la vista previa admite el propio panel como marco", () => {
    expect(buildCsp({ ...base, frameAncestors: "'self'" })).toContain("frame-ancestors 'self'");
  });
});
