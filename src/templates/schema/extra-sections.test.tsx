import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { lodgingSchema, personSchema } from "@/features/invitation-editor/schemas";
import { DEMO_INVITATIONS } from "../demo/demo-content";
import { InvitationRenderer } from "../renderer/invitation-renderer";
import { buildInvitationModel } from "./invitation";
import { parseSectionConfig } from "./sections";

const section = (type: string, config: Record<string, unknown>, sortOrder = 5) => ({
  id: `s-${type}`, type, sortOrder, isVisible: true, schemaVersion: 1, config,
});
function html(sections: ReturnType<typeof section>[], extra: Record<string, unknown> = {}) {
  const payload = { ...structuredClone(DEMO_INVITATIONS.romantic), people: [], lodgings: [], ...extra, sections };
  return renderToStaticMarkup(
    <InvitationRenderer model={buildInvitationModel(payload)} mode="public" mediaBaseUrl="https://cdn.example/" now={null} />,
  );
}
const photo = { pathLarge: "org/a/event/b/x-1600.webp", pathSmall: "org/a/event/b/x-800.webp", width: 1200, height: 1600, alt: null };
const EVENT = "00000000-0000-4000-8000-000000000001";

describe("secciones de MP+2 (ADR-037)", () => {
  it("sin contenido, ninguna se muestra", () => {
    const out = html(["important_people", "lodging", "quote", "social", "video"].map((type, i) => section(type, {}, i + 1)));
    for (const type of ["important_people", "lodging", "quote", "social", "video"]) expect(out).not.toContain(`id="seccion-${type.replace("_", "-")}"`);
  });

  it("el video no pide nada a YouTube ni a Vimeo hasta tocarlo", () => {
    const out = html([section("video", { url: "https://youtu.be/dQw4w9WgXcQ" })]);
    expect(out).toContain("Ver video");
    expect(out).not.toContain("<iframe");
    expect(out).not.toMatch(/(src|href|srcset)="[^"]*(youtube|ytimg|vimeo)/i);
  });

  it("los enlaces se guardan normalizados y los ajenos se rechazan", () => {
    expect(parseSectionConfig("video", 1, { url: "https://youtu.be/dQw4w9WgXcQ?si=x" })).toMatchObject({
      ok: true, config: { url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ" },
    });
    expect(parseSectionConfig("video", 1, { url: "https://evil.example/v" })).toMatchObject({ ok: false, reason: expect.stringContaining("Pega el enlace") });
    expect(parseSectionConfig("social", 1, { instagram: "https://www.instagram.com/p/X/" })).toMatchObject({ ok: false });
    expect(parseSectionConfig("social", 1, { instagram: "@Ana", hashtag: "#Boda Ana" })).toMatchObject({ ok: true, config: { instagram: "ana", hashtag: "BodaAna" } });
  });

  it("personas: la foto lleva el nombre como texto alternativo; sin foto, la inicial", () => {
    const out = html([section("important_people", {})], { people: [{ id: "1", name: "Camila", role: "Dama", photo }, { id: "2", name: "Renata" }] });
    expect(out).toContain('alt="Camila"');
    expect(out).toContain(">R</span>");
  });

  it("hospedaje: enlaces seguros y teléfono marcable", () => {
    const out = html([section("lodging", {})], {
      lodgings: [
        { id: "1", name: "Hotel Uno", phone: "(55) 1234-5678", bookingUrl: "https://hotel.example/r", discountCode: "BODA" },
        { id: "2", name: "Hotel Dos", bookingUrl: "javascript:alert(1)" },
      ],
    });
    expect(out).toContain('href="tel:5512345678"');
    expect(out).toContain('href="https://hotel.example/r"');
    expect(out).not.toContain("javascript:");
  });

  it("lugares: tipo y foto; una versión publicada sin esos datos sigue funcionando", () => {
    const base = { id: "l", address: "Calle 1", mapsUrl: null, wazeUrl: null, directions: null };
    const out = html([section("location", {})], { locations: [{ ...base, name: "Templo", kind: "ceremony", photo }, { ...base, id: "m", name: "Antes" }] });
    expect(out).toContain("Ceremonia");
    expect(out).toContain('alt="Templo"');
    expect(out).toContain("Antes");
  });

  it("valida los formularios de personas y hoteles", () => {
    expect(personSchema.safeParse({ eventId: EVENT, name: "Ana", role: "", phrase: "", mediaId: "" }).success).toBe(true);
    expect(personSchema.safeParse({ eventId: EVENT, name: "A" }).success).toBe(false);
    const hotel = { eventId: EVENT, name: "Hotel", address: "", phone: "", bookingUrl: "", discountCode: "", priceNote: "", distanceNote: "" };
    expect(lodgingSchema.safeParse(hotel).success).toBe(true);
    expect(lodgingSchema.safeParse({ ...hotel, bookingUrl: "http://hotel.example" }).success).toBe(false);
    expect(lodgingSchema.safeParse({ ...hotel, phone: "llámame" }).success).toBe(false);
  });
});
