import { describe, expect, it } from "vitest";
import { themeConfigSchema } from "@/templates/schema/theme";
import { type Draft, type DraftSection, fingerprint, moveSection, savable, sectionErrors } from "./draft";

const section = (id: string, type: DraftSection["type"], sortOrder: number, config: Record<string, unknown> = {}, isVisible = true): DraftSection => ({
  id,
  type,
  sortOrder,
  config,
  isVisible,
});
const draft = (sections: DraftSection[]): Draft => ({ templateId: "romantic", theme: themeConfigSchema.parse({}), sections });
const incomplete = { items: [{ role: "Padrinos", names: "" }] };

describe("fingerprint", () => {
  it("ignora el orden de las claves y los valores que el esquema normaliza", () => {
    const a = draft([section("a", "hero", 0, { title: "Ana", phrase: "Hola" }), section("b", "story", 1, { text: "Texto" })]);
    const b = draft([section("b", "story", 1, { text: " Texto ", milestones: [] }), section("a", "hero", 0, { phrase: "Hola", title: "Ana", subtitle: "" })]);
    expect(fingerprint(a)).toBe(fingerprint(b));
  });

  it("cambia con el texto, la visibilidad, el orden y el estilo", () => {
    const base = draft([section("a", "story", 1, { text: "Uno" })]);
    const variants = [
      draft([section("a", "story", 1, { text: "Dos" })]),
      draft([section("a", "story", 1, { text: "Uno" }, false)]),
      draft([section("a", "story", 2, { text: "Uno" })]),
      { ...base, templateId: "elegant" },
    ];
    expect(new Set([base, ...variants].map(fingerprint)).size).toBe(5);
  });
});

describe("savable", () => {
  it("una parte incompleta conserva su último contenido guardado y no frena las demás", () => {
    const saved = draft([section("a", "couple_or_host", 1, { items: [] }), section("b", "footer", 12, {})]);
    const now = draft([section("a", "couple_or_host", 1, incomplete), section("b", "footer", 12, { closingMessage: "Gracias" })]);
    expect(Object.keys(sectionErrors(now.sections))).toEqual(["a"]);
    const result = savable(now, saved);
    expect(result.sections[0]!.config).toEqual({ items: [] });
    expect(result.sections[1]!.config).toEqual({ closingMessage: "Gracias" });
    expect(sectionErrors(result.sections)).toEqual({});
  });
});

describe("moveSection", () => {
  const sections = [
    section("hero", "hero", 0),
    section("a", "intro", 1),
    section("oculta", "story", 2, {}, false),
    section("b", "countdown", 3),
    section("fin", "footer", 12),
  ];
  it("salta las ocultas e intercambia posiciones sin repetirlas", () => {
    const moved = moveSection(sections, "b", -1);
    expect(moved.find((s) => s.id === "b")!.sortOrder).toBe(1);
    expect(moved.find((s) => s.id === "a")!.sortOrder).toBe(3);
    expect(new Set(moved.map((s) => s.sortOrder)).size).toBe(sections.length);
  });
  it("no mueve la portada ni la despedida, ni más allá de los extremos", () => {
    for (const [id, direction] of [["hero", 1], ["fin", -1], ["a", -1], ["b", 1]] as const) {
      expect(moveSection(sections, id, direction)).toBe(sections);
    }
  });
});
