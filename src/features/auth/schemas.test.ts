import { describe, expect, it } from "vitest";
import { newPasswordSchema, signInSchema, signUpSchema } from "./schemas";

const validSignUp = {
  fullName: "  Mariana   López ",
  email: " Mariana@Example.COM ",
  password: "secreto123",
  organizationName: "",
  acceptTerms: "on",
};

describe("signUpSchema", () => {
  it("normaliza nombre y correo; organización vacía queda indefinida", () => {
    const result = signUpSchema.parse(validSignUp);
    expect(result.fullName).toBe("Mariana López");
    expect(result.email).toBe("mariana@example.com");
    expect(result.organizationName).toBeUndefined();
  });

  it("conserva el nombre de organización normalizado", () => {
    const result = signUpSchema.parse({ ...validSignUp, organizationName: " Boda  de Mariana " });
    expect(result.organizationName).toBe("Boda de Mariana");
  });

  it.each([
    ["corta", "abc12"],
    ["sin números", "solamenteletras"],
    ["sin letras", "1234567890"],
    ["demasiado larga", `a1${"x".repeat(80)}`],
  ])("rechaza contraseña %s", (_name, password) => {
    const result = signUpSchema.safeParse({ ...validSignUp, password });
    expect(result.success).toBe(false);
  });

  it("exige aceptar los términos", () => {
    const result = signUpSchema.safeParse({ ...validSignUp, acceptTerms: undefined });
    expect(result.success).toBe(false);
  });

  it("rechaza correo inválido y nombre corto", () => {
    const result = signUpSchema.safeParse({ ...validSignUp, email: "no-es-correo", fullName: "A" });
    expect(result.success).toBe(false);
    if (!result.success) {
      const fields = result.error.issues.map((issue) => issue.path[0]);
      expect(fields).toEqual(expect.arrayContaining(["email", "fullName"]));
    }
  });
});

describe("signInSchema", () => {
  it("no aplica la política de contraseña al iniciar sesión (no revela reglas)", () => {
    expect(signInSchema.safeParse({ email: "a@b.co", password: "x" }).success).toBe(true);
  });

  it("exige contraseña", () => {
    expect(signInSchema.safeParse({ email: "a@b.co", password: "" }).success).toBe(false);
  });
});

describe("newPasswordSchema", () => {
  it("exige que coincidan", () => {
    const result = newPasswordSchema.safeParse({ password: "secreto123", confirmPassword: "secreto124" });
    expect(result.success).toBe(false);
    if (!result.success) expect(result.error.issues[0]?.path).toEqual(["confirmPassword"]);
  });

  it("acepta contraseñas válidas e iguales", () => {
    expect(newPasswordSchema.safeParse({ password: "secreto123", confirmPassword: "secreto123" }).success).toBe(true);
  });
});
