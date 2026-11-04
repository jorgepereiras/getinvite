import { describe, expect, it } from "vitest";
import { DEMO_INVITATIONS } from "../demo/demo-content";
import { getTemplate, TEMPLATES } from "../registry";
import { buildInvitationModel } from "./invitation";
import { parseSectionConfig, SECTION_SCHEMAS, SECTION_TYPES } from "./sections";
import { contrastRatio, resolveTheme } from "./theme";

describe("esquema de secciones", () => {
  it("registra los 13 tipos con una versión vigente", () => {
    expect(SECTION_TYPES).toHaveLength(13);
    for (const type of SECTION_TYPES) {
      expect(SECTION_SCHEMAS[type].current).toBeGreaterThanOrEqual(1);
      // Una configuración vacía es válida (valores por defecto): los eventos nuevos no se rompen.
      expect(parseSectionConfig(type, 1, {}).ok).toBe(true);
    }
  });

  it("descarta claves desconocidas (no se interpreta nada que no esté en el esquema)", () => {
    const result = parseSectionConfig("hero", 1, { title: "Ana & Diego", onClick: "alert(1)", html: "<b>x</b>" });
    expect(result.ok && result.config).toEqual({ title: "Ana & Diego" });
  });

  it("normaliza texto: espacios, caracteres de control y saltos de línea", () => {
    const result = parseSectionConfig("intro", 1, { text: "  Hola\u0000   mundo\r\n\n\n\nfin  " });
    expect(result.ok && result.config.text).toBe("Hola mundo\n\nfin");
  });

  it.each([
    ["texto demasiado largo", "hero", { title: "x".repeat(81) }],
    ["tipo incorrecto", "couple_or_host", { items: "no-es-lista" }],
    ["color no hexadecimal", "dress_code", { suggestedColors: [{ name: "Rojo", hex: "red; background:url(x)" }] }],
    ["demasiados elementos", "story", { milestones: Array.from({ length: 11 }, () => ({ text: "x" })) }],
    ["código de vestimenta desconocido", "dress_code", { code: "pijama" }],
  ] as const)("rechaza %s", (_name, type, config) => {
    expect(parseSectionConfig(type, 1, config).ok).toBe(false);
  });

  it("rechaza versiones futuras o inválidas y configuraciones que no son objetos", () => {
    expect(parseSectionConfig("hero", 99, {}).ok).toBe(false);
    expect(parseSectionConfig("hero", 0, {}).ok).toBe(false);
    expect(parseSectionConfig("hero", 1, "texto").ok).toBe(false);
    expect(parseSectionConfig("hero", 1, null).ok).toBe(false);
  });
});

describe("tema", () => {
  const romantic = getTemplate("romantic")!;

  it("usa la paleta indicada y cae a la de la plantilla si es desconocida", () => {
    expect(resolveTheme(romantic, { paletteId: "sage" }).palette.id).toBe("sage");
    const unknown = resolveTheme(romantic, { paletteId: "neon" });
    expect(unknown.palette.id).toBe("blush");
    expect(unknown.issues.length).toBeGreaterThan(0);
  });

  it("tema inválido no rompe: valores por defecto", () => {
    const theme = resolveTheme(romantic, { schemaVersion: 7, accent: "url(javascript:alert(1))" });
    expect(theme.palette.id).toBe("blush");
    expect(Object.values(theme.cssVars).join(" ")).not.toContain("javascript");
  });

  it("acepta un acento con contraste suficiente y rechaza uno ilegible", () => {
    expect(resolveTheme(romantic, { accent: "#7A2E36" }).palette.accent).toBe("#7A2E36");
    const low = resolveTheme(romantic, { accent: "#F2D7DA" });
    expect(low.palette.accent).toBe("#94474F");
  });

  it("todas las paletas cumplen contraste AA (texto/fondo, texto secundario/fondo, botón)", () => {
    for (const template of TEMPLATES) {
      for (const palette of template.palettes) {
        expect(contrastRatio(palette.text, palette.bg), `${template.id}/${palette.id} texto`).toBeGreaterThanOrEqual(4.5);
        expect(contrastRatio(palette.textMuted, palette.bg), `${template.id}/${palette.id} secundario`).toBeGreaterThanOrEqual(4.5);
        expect(contrastRatio(palette.accent, palette.accentContrast), `${template.id}/${palette.id} botón`).toBeGreaterThanOrEqual(4.5);
      }
    }
  });
});

describe("modelo de invitación", () => {
  it("las 3 demostraciones son válidas, sin problemas y con su plantilla", () => {
    for (const [id, payload] of Object.entries(DEMO_INVITATIONS)) {
      const model = buildInvitationModel(payload);
      expect(model.issues, id).toEqual([]);
      expect(model.template.id).toBe(id);
      expect(model.sections[0]?.type).toBe("hero");
      expect(model.sections.at(-1)?.type).toBe("footer");
    }
  });

  it("una sección inválida se omite y el resto se conserva", () => {
    const payload = structuredClone(DEMO_INVITATIONS.romantic);
    const total = payload.sections.length;
    payload.sections[1] = { ...(payload.sections[1] as object), config: { text: 12345 } };
    payload.sections.push({ id: "x", type: "carrusel_3d", sortOrder: 5, isVisible: true, schemaVersion: 1, config: {} });
    payload.sections.push("basura");
    const model = buildInvitationModel(payload);
    expect(model.sections).toHaveLength(total - 1);
    expect(model.issues.map((issue) => issue.type)).toEqual(["intro", "carrusel_3d", "?"]);
  });

  it("ignora secciones ocultas y duplicadas; portada primero y cierre al final", () => {
    const payload = structuredClone(DEMO_INVITATIONS.elegant);
    payload.sections.reverse();
    payload.sections.push({ id: "dup", type: "rsvp", sortOrder: 3, isVisible: true, schemaVersion: 1, config: {} });
    payload.sections.push({ id: "oculta", type: "gallery", sortOrder: 9, isVisible: false, schemaVersion: 1, config: {} });
    const model = buildInvitationModel(payload);
    expect(model.sections[0]?.type).toBe("hero");
    expect(model.sections.at(-1)?.type).toBe("footer");
    expect(model.sections.filter((section) => section.type === "rsvp")).toHaveLength(1);
    expect(model.sections.some((section) => section.type === "gallery")).toBe(false);
  });

  it("plantilla desconocida usa la predeterminada del tipo de evento", () => {
    const payload = structuredClone(DEMO_INVITATIONS.celebration);
    payload.event.templateId = "inexistente" as never;
    const model = buildInvitationModel(payload);
    expect(model.template.eventTypes).toContain("xv");
    expect(model.issues.some((issue) => issue.type === "template")).toBe(true);
  });

  it("descarta enlaces de mapas y mesas de regalos no permitidos", () => {
    const payload = structuredClone(DEMO_INVITATIONS.romantic);
    payload.locations[0]!.mapsUrl = "javascript:alert(1)";
    payload.locations[0]!.wazeUrl = "https://evil.example/waze";
    payload.giftRegistries = [
      { id: "g1", name: "Ok", url: "https://tienda.example/mesa/1" },
      { id: "g2", name: "Malo", url: "javascript:alert(1)" },
    ];
    const model = buildInvitationModel(payload);
    expect(model.locations[0]?.mapsUrl).toBeNull();
    expect(model.locations[0]?.wazeUrl).toBeNull();
    expect(model.giftRegistries.map((registry) => registry.id)).toEqual(["g1"]);
  });

  it("estructura general inválida (sin evento) se rechaza", () => {
    expect(() => buildInvitationModel({ schemaVersion: 1, sections: [] })).toThrow();
  });
});
