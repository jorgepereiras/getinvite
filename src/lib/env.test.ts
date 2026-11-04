import { afterEach, describe, expect, it, vi } from "vitest";
import { readSupabasePublicConfig } from "./env";

function withEnv(url: string | undefined, key: string | undefined) {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", url ?? "");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", key ?? "");
}

const jwt = (role: string) =>
  `x.${Buffer.from(JSON.stringify({ role })).toString("base64url")}.y`;

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("readSupabasePublicConfig", () => {
  it("acepta URL https y clave publishable", () => {
    withEnv("https://abc.supabase.co", "sb_publishable_123");
    expect(readSupabasePublicConfig().ok).toBe(true);
  });

  it("informa variables faltantes sin lanzar", () => {
    withEnv(undefined, undefined);
    const result = readSupabasePublicConfig();
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.issues.join(" ")).toContain("NEXT_PUBLIC_SUPABASE_URL");
  });

  it.each([
    ["clave secreta", "sb_secret_123"],
    ["JWT service_role", jwt("service_role")],
  ])("rechaza %s en una variable pública", (_name, key) => {
    withEnv("https://abc.supabase.co", key);
    expect(readSupabasePublicConfig().ok).toBe(false);
  });

  it("rechaza http fuera de localhost", () => {
    withEnv("http://abc.supabase.co", "sb_publishable_123");
    expect(readSupabasePublicConfig().ok).toBe(false);
  });
});
