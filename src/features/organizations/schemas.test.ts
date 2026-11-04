import { describe, expect, it } from "vitest";
import { organizationIdSchema, renameOrganizationSchema } from "./schemas";

describe("organizationIdSchema (identificadores del navegador)", () => {
  it("acepta un UUID", () => {
    expect(organizationIdSchema.safeParse("6f9619ff-8b86-4d11-b42d-00c04fc964ff").success).toBe(true);
  });

  it.each(["", "1", "../otra", "6f9619ff-8b86-4d11-b42d-00c04fc964ff' or 1=1"])(
    "rechaza %s",
    (value) => {
      expect(organizationIdSchema.safeParse(value).success).toBe(false);
    },
  );
});

describe("renameOrganizationSchema", () => {
  it("normaliza espacios", () => {
    const result = renameOrganizationSchema.parse({
      organizationId: "6f9619ff-8b86-4d11-b42d-00c04fc964ff",
      name: "  Boda   de Mariana ",
    });
    expect(result.name).toBe("Boda de Mariana");
  });

  it("rechaza nombres de menos de 2 o más de 80 caracteres", () => {
    const id = "6f9619ff-8b86-4d11-b42d-00c04fc964ff";
    expect(renameOrganizationSchema.safeParse({ organizationId: id, name: "a" }).success).toBe(false);
    expect(renameOrganizationSchema.safeParse({ organizationId: id, name: "x".repeat(81) }).success).toBe(false);
  });
});
