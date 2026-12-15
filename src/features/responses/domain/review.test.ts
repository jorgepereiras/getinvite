import { describe, expect, it } from "vitest";
import { openRsvpSchema } from "@/features/public-invitation/open-rsvp-schema";
import { findSimilarGroups, namesLookAlike } from "./review";

describe("sugerencias al revisar (S-15)", () => {
  it("nombres parecidos: iguales sin acentos o mismo nombre e inicial del apellido", () => {
    expect(namesLookAlike("José Pérez", "jose  PEREZ")).toBe(true);
    expect(namesLookAlike("Carlos M.", "Carlos Méndez")).toBe(true);
    expect(namesLookAlike("Carlos Méndez Ruiz", "Carlos Rodríguez")).toBe(true);
    expect(namesLookAlike("Carlos", "Carlos Méndez")).toBe(false);
    expect(namesLookAlike("Carlos Méndez", "Ana Méndez")).toBe(false);
  });

  it("sugiere grupos por invitado o por nombre del grupo", () => {
    const groups = [
      { id: "g1", name: "Familia Méndez", namedNames: ["Carlos Méndez", "Rosa Ruiz"] },
      { id: "g2", name: "Ana Sola", namedNames: [] },
      { id: "g3", name: "Familia López", namedNames: ["Luis López"] },
    ];
    expect(findSimilarGroups("carlos m.", groups)).toEqual([{ groupId: "g1", groupName: "Familia Méndez", personName: "Carlos Méndez" }]);
    expect(findSimilarGroups("Ana Sola", groups)).toEqual([{ groupId: "g2", groupName: "Ana Sola", personName: "Ana Sola" }]);
    expect(findSimilarGroups("Pedro Páramo", groups)).toEqual([]);
  });
});

describe("formulario de confirmación abierta (F-13)", () => {
  const base = { submissionId: crypto.randomUUID(), fullName: "  Carlos   Méndez ", attending: true, attendees: 2, companions: ["Rosa Ruiz"], phone: "55 1234 5678", message: "" };

  it("normaliza nombre y teléfono", () => {
    const parsed = openRsvpSchema.parse(base);
    expect(parsed.fullName).toBe("Carlos Méndez");
    expect(parsed.phone).toBe("+525512345678");
    expect(openRsvpSchema.parse({ ...base, phone: "" }).phone).toBeNull();
  });

  it("exige un nombre por acompañante cuando asiste", () => {
    expect(openRsvpSchema.safeParse({ ...base, companions: [] }).success).toBe(false);
    expect(openRsvpSchema.safeParse({ ...base, companions: ["R"] }).success).toBe(false);
  });

  it("si no asiste, se guarda como una persona sin acompañantes", () => {
    const parsed = openRsvpSchema.parse({ ...base, attending: false, attendees: 3, companions: [] });
    expect(parsed.attendees).toBe(1);
    expect(parsed.companions).toEqual([]);
  });

  it("rechaza teléfonos inválidos y más de 10 personas", () => {
    expect(openRsvpSchema.safeParse({ ...base, phone: "abc" }).success).toBe(false);
    expect(openRsvpSchema.safeParse({ ...base, attendees: 11, companions: Array(10).fill("Ana Ruiz") }).success).toBe(false);
  });
});
