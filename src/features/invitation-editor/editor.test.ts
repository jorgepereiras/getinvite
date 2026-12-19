import { describe, expect, it } from "vitest";
import { isValidClabe } from "./domain/clabe";
import { bankAccountSchema, giftRegistrySchema, saveDraftSchema, scheduleItemSchema, validateSectionOrder, type DraftSection } from "./schemas";

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const EVENT = id(999);

function sections(): DraftSection[] {
  const types = ["hero", "intro", "couple_or_host", "event_details", "countdown", "story", "schedule", "location", "dress_code", "gallery", "gift_registry", "rsvp", "footer"] as const;
  return types.map((type, index) => ({ id: id(index + 1), type, isVisible: true, sortOrder: type === "footer" ? 99 : index, config: {} }));
}

describe("orden de secciones del editor", () => {
  it("acepta el orden por defecto", () => {
    expect(validateSectionOrder(sections())).toBeNull();
  });

  it("rechaza mover u ocultar la portada o el cierre", () => {
    const hidden = sections();
    hidden[0]!.isVisible = false;
    expect(validateSectionOrder(hidden)).toMatch(/portada/);
    const moved = sections();
    moved[12]!.sortOrder = 5;
    moved[5]!.sortOrder = 99;
    expect(validateSectionOrder(moved)).not.toBeNull();
  });

  it("rechaza posiciones repetidas", () => {
    const duplicated = sections();
    duplicated[3]!.sortOrder = 2;
    expect(validateSectionOrder(duplicated)).toMatch(/misma posición/);
  });

  it("acepta intercambiar dos secciones intermedias", () => {
    const swapped = sections();
    swapped[2]!.sortOrder = 3;
    swapped[3]!.sortOrder = 2;
    expect(validateSectionOrder(swapped)).toBeNull();
  });
});

describe("saveDraftSchema", () => {
  it("valida tema solo con valores del catálogo y colores hex", () => {
    const base = { eventId: EVENT, version: 3, sections: sections() };
    expect(saveDraftSchema.safeParse({ ...base, theme: { paletteId: "sage", accent: "#7A2E36" } }).success).toBe(true);
    expect(saveDraftSchema.safeParse({ ...base, theme: { accent: "red; background: url(x)" } }).success).toBe(false);
    expect(saveDraftSchema.safeParse({ ...base, theme: {}, version: 0 }).success).toBe(false);
  });

  it("rechaza tipos de sección desconocidos", () => {
    const bad = sections();
    (bad[1] as { type: string }).type = "html_libre";
    expect(saveDraftSchema.safeParse({ eventId: EVENT, version: 1, theme: {}, sections: bad }).success).toBe(false);
  });
});

describe("listas del editor", () => {
  it("programa: exige fecha, hora y título", () => {
    expect(scheduleItemSchema.safeParse({ eventId: EVENT, date: "2027-06-14", time: "18:00", title: "Ceremonia" }).success).toBe(true);
    expect(scheduleItemSchema.safeParse({ eventId: EVENT, date: "2027-06-14", time: "25:00", title: "C" }).success).toBe(false);
  });

  it("mesas de regalos: solo https", () => {
    expect(giftRegistrySchema.safeParse({ eventId: EVENT, name: "Liverpool", url: "https://mesa.example/123" }).success).toBe(true);
    expect(giftRegistrySchema.safeParse({ eventId: EVENT, name: "Liverpool", url: "http://mesa.example" }).success).toBe(false);
    expect(giftRegistrySchema.safeParse({ eventId: EVENT, name: "X", url: "javascript:alert(1)" }).success).toBe(false);
  });

  it("cuentas: CLABE válida o número de cuenta", () => {
    const base = { eventId: EVENT, holderName: "Ana Ríos", bankName: "Banco" };
    const clabeBase = "00218070000000000";
    const weights = [3, 7, 1];
    let sum = 0;
    for (let i = 0; i < 17; i += 1) sum += (Number(clabeBase[i]) * weights[i % 3]!) % 10;
    const valid = clabeBase + ((10 - (sum % 10)) % 10);
    expect(isValidClabe(valid)).toBe(true);
    expect(isValidClabe(valid.slice(0, 17) + ((Number(valid[17]) + 1) % 10))).toBe(false);
    expect(bankAccountSchema.safeParse({ ...base, clabe: valid }).success).toBe(true);
    expect(bankAccountSchema.safeParse({ ...base, accountNumber: "12345678" }).success).toBe(true);
    expect(bankAccountSchema.safeParse({ ...base }).success).toBe(false);
  });
});
