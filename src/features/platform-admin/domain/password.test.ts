import { describe, expect, it } from "vitest";
import { passwordSchema } from "@/features/auth/schemas";
import { generateTemporaryPassword } from "./password";

describe("contraseña temporal", () => {
  it("formato legible, sin caracteres ambiguos y con las tres clases", () => {
    for (let i = 0; i < 500; i += 1) {
      const password = generateTemporaryPassword();
      expect(password).toMatch(/^[A-Za-z2-9]{4}(-[A-Za-z2-9]{4}){3}$/);
      expect(password).not.toMatch(/[01OIlo]/);
      expect(password).toMatch(/[A-Z]/);
      expect(password).toMatch(/[a-z]/);
      expect(password).toMatch(/\d/);
      expect(passwordSchema.safeParse(password).success).toBe(true);
    }
  });

  it("no se repite", () => {
    const set = new Set(Array.from({ length: 1000 }, generateTemporaryPassword));
    expect(set.size).toBe(1000);
  });
});
