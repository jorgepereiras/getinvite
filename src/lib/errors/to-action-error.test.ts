import { AuthApiError } from "@supabase/supabase-js";
import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { SupabaseConfigError } from "@/lib/env";
import { AppError } from "./app-error";
import { toActionError } from "./to-action-error";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("toActionError", () => {
  it("credenciales inválidas: mensaje genérico que no revela si el correo existe", () => {
    const result = toActionError(new AuthApiError("Invalid login credentials", 400, "invalid_credentials"));
    expect(result.error.code).toBe("INVALID_CREDENTIALS");
    expect(result.error.message).toBe("Correo o contraseña incorrectos.");
  });

  it("límite de peticiones de Auth", () => {
    const result = toActionError(new AuthApiError("Too many", 429, "over_request_rate_limit"));
    expect(result.error.code).toBe("RATE_LIMITED");
  });

  it("contraseña débil incluye error de campo", () => {
    const result = toActionError(new AuthApiError("weak", 422, "weak_password"));
    expect(result.error.code).toBe("WEAK_PASSWORD");
    expect(result.error.fieldErrors?.password).toBeDefined();
  });

  it("códigos de la base (raise exception) se traducen", () => {
    const result = toActionError({ code: "P0001", message: "LAST_OWNER", details: null, hint: null });
    expect(result.error.code).toBe("CONFLICT");
  });

  it("AppError conserva código y mensaje", () => {
    const result = toActionError(new AppError("FORBIDDEN", "Sin permiso."));
    expect(result.error).toEqual({ code: "FORBIDDEN", message: "Sin permiso." });
  });

  it("ZodError produce errores por campo", () => {
    const parsed = z.object({ name: z.string().min(2) }).safeParse({ name: "a" });
    if (parsed.success) throw new Error("se esperaba error");
    const result = toActionError(parsed.error);
    expect(result.error.code).toBe("VALIDATION");
    expect(result.error.fieldErrors?.name).toHaveLength(1);
  });

  it("configuración faltante no expone detalles al usuario", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const result = toActionError(new SupabaseConfigError(["NEXT_PUBLIC_SUPABASE_URL: falta el valor"]));
    expect(result.error.code).toBe("CONFIGURATION");
    expect(result.error.message).not.toContain("NEXT_PUBLIC");
  });

  it("errores inesperados: mensaje genérico y registro sin datos sensibles", () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const result = toActionError(new Error("detalle interno con datos"));
    expect(result.error.code).toBe("INTERNAL");
    expect(result.error.message).not.toContain("detalle interno");
    expect(log).toHaveBeenCalledOnce();
  });
});
