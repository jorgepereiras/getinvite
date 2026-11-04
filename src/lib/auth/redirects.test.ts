import { describe, expect, it } from "vitest";
import { loginPath, safeNextPath } from "./redirects";

describe("safeNextPath (prevención de redirecciones abiertas)", () => {
  it.each([
    ["/app", "/app"],
    ["/app/123/settings", "/app/123/settings"],
    ["/app?tab=1", "/app?tab=1"],
    ["/reset-password", "/reset-password"],
    ["/admin", "/admin"],
    ["/admin/organizations?q=boda", "/admin/organizations?q=boda"],
  ])("acepta la ruta interna %s", (input, expected) => {
    expect(safeNextPath(input)).toBe(expected);
  });

  it.each([
    ["URL absoluta", "https://evil.example/app"],
    ["protocol-relative", "//evil.example/app"],
    ["barra invertida", "/\\evil.example"],
    ["javascript:", "javascript:alert(1)"],
    ["ruta no permitida", "/operator"],
    ["prefijo engañoso", "/application"],
    ["prefijo engañoso de admin", "/administrador"],
    ["salto de línea", "/app\r\nSet-Cookie: x=1"],
    ["vacía", ""],
    ["no string", 42],
    ["traversal fuera de /app", "/app/../login"],
  ])("rechaza %s", (_name, input) => {
    expect(safeNextPath(input)).toBe("/app");
  });

  it("usa el valor por defecto indicado", () => {
    expect(safeNextPath("https://evil.example", "/")).toBe("/");
  });
});

describe("loginPath", () => {
  it("incluye next codificado cuando es válido", () => {
    expect(loginPath("/app/abc")).toBe("/login?next=%2Fapp%2Fabc");
  });

  it("omite next cuando no es válido", () => {
    expect(loginPath("https://evil.example")).toBe("/login");
  });
});
