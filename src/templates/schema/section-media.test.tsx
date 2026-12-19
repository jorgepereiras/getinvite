import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { setSectionMediaSchema } from "@/features/invitation-editor/schemas";
import { DEMO_INVITATIONS } from "../demo/demo-content";
import { TEMPLATES } from "../registry";
import { InvitationRenderer } from "../renderer/invitation-renderer";
import { buildInvitationModel } from "./invitation";

const photo = (name: string, alt: string | null = null) => ({
  pathLarge: `org/a/event/b/${name}-1600.webp`,
  pathSmall: `org/a/event/b/${name}-800.webp`,
  width: 1200,
  height: 1600,
  alt,
});

type Row = { type: string; config: Record<string, unknown>; media?: unknown };
function withSection(type: string, patch: Partial<Row>, theme: Record<string, unknown> = {}) {
  const payload = structuredClone(DEMO_INVITATIONS.romantic);
  payload.event.theme = { ...(payload.event.theme as object), ...theme };
  payload.sections = payload.sections.map((section) => ((section as Row).type === type ? { ...(section as Row), ...patch } : section));
  return payload;
}
const render = (payload: unknown) =>
  renderToStaticMarkup(
    <InvitationRenderer model={buildInvitationModel(payload)} mode="public" mediaBaseUrl="https://cdn.example/" now={null} />,
  );
const sectionHtml = (html: string, id: string) => html.slice(html.indexOf(`id="${id}"`)).split(/<\/(?:section|footer)>/)[0] ?? "";

describe("fotos por sección (MP+1)", () => {
  it("los límites de cada plantilla caben en el tope de la base (10)", () => {
    for (const template of TEMPLATES) {
      for (const limits of Object.values(template.sectionMedia)) {
        for (const max of Object.values(limits)) {
          expect(max).toBeGreaterThan(0);
          expect(max).toBeLessThanOrEqual(10);
        }
      }
    }
  });

  it("recorta al límite de la plantilla y descarta espacios que la sección no admite", () => {
    const model = buildInvitationModel(
      withSection("story", { media: { photos: Array.from({ length: 8 }, (_, i) => photo(`s${i}`)), background: [photo("fondo")] } }),
    );
    const story = model.sections.find((section) => section.type === "story");
    expect(story?.media.photos).toHaveLength(4);
    expect(story?.media.background).toEqual([]);
  });

  it("fotos inválidas no ocultan la sección: se registra el problema", () => {
    const model = buildInvitationModel(withSection("story", { media: { photos: [{ pathLarge: 1 }] } }));
    expect(model.sections.find((section) => section.type === "story")?.media).toEqual({});
    expect(model.issues.some((issue) => issue.reason === "fotos de la sección inválidas")).toBe(true);
  });

  it("muestra las fotos con su descripción y la versión ligera", () => {
    const html = sectionHtml(render(withSection("story", { media: { photos: [photo("uno", "En la playa"), photo("dos")] } })), "seccion-story");
    expect(html).toContain('alt="En la playa"');
    expect(html).toContain('alt="Foto 2"');
    expect(html).toContain("https://cdn.example/org/a/event/b/uno-800.webp 800w");
  });

  it("una sección con foto y sin texto se muestra", () => {
    const html = render(withSection("couple_or_host", { config: {}, media: { photos: [photo("padres")] } }));
    expect(html).toContain("padres-800.webp");
    expect(render(withSection("couple_or_host", { config: {} }))).not.toContain('id="seccion-couple-or-host"');
  });

  it("introducción y cierre: foto o, si no hay, la ilustración del diseño", () => {
    const empty = render(DEMO_INVITATIONS.romantic);
    expect(sectionHtml(empty, "seccion-intro")).toContain("template-backdrop");
    expect(sectionHtml(empty, "seccion-footer")).toContain("template-backdrop");

    const intro = sectionHtml(render(withSection("intro", { media: { background: [photo("fondo")] } })), "seccion-intro");
    expect(intro).toContain("fondo-800.webp");
    expect(intro).not.toContain("template-backdrop");
    const footer = sectionHtml(render(withSection("footer", { media: { photos: [photo("cierre")] } })), "seccion-footer");
    expect(footer).toContain("cierre-800.webp");
    expect(footer).not.toContain("template-backdrop");
  });

  it("texto blanco legible (AA, 4.5:1) sobre la foto más clara posible en todas las paletas", () => {
    const VEIL = 0.3; // SectionBackground: segundo velo negro
    const html = render(withSection("intro", { media: { background: [photo("fondo")] } }));
    expect(html).toContain(`bg-[rgba(0,0,0,${VEIL})]`);
    const channel = (value: number) => (value / 255 <= 0.03928 ? value / 255 / 12.92 : ((value / 255 + 0.055) / 1.055) ** 2.4);
    for (const palette of TEMPLATES.flatMap((template) => template.palettes)) {
      const [r = 0, g = 0, b = 0, alpha = 0] = (palette.overlay.match(/[\d.]+/g) ?? []).map(Number);
      const [lr = 0, lg = 0, lb = 0] = [r, g, b].map((value) => channel((value * alpha + 255 * (1 - alpha)) * (1 - VEIL)));
      const contrast = 1.05 / (0.2126 * lr + 0.7152 * lg + 0.0722 * lb + 0.05);
      expect(contrast, palette.id).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("sin ornamentos tampoco hay ilustración", () => {
    expect(render(withSection("intro", {}, { ornaments: false }))).not.toContain("template-backdrop");
  });

  it("la entrada rechaza repetidas, espacios desconocidos y más de 10", () => {
    const base = { eventId: crypto.randomUUID(), sectionId: crypto.randomUUID(), slot: "photos" };
    const id = crypto.randomUUID();
    expect(setSectionMediaSchema.safeParse({ ...base, mediaIds: [id] }).success).toBe(true);
    expect(setSectionMediaSchema.safeParse({ ...base, mediaIds: [id, id] }).success).toBe(false);
    expect(setSectionMediaSchema.safeParse({ ...base, slot: "video", mediaIds: [] }).success).toBe(false);
    expect(setSectionMediaSchema.safeParse({ ...base, mediaIds: Array.from({ length: 11 }, () => crypto.randomUUID()) }).success).toBe(false);
  });
});
