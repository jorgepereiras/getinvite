import jsQR from "jsqr";
import { PNG } from "pngjs";
import { describe, expect, it, vi } from "vitest";
import {
  buildWhatsAppUrl,
  DEFAULT_TEMPLATES,
  publicShareText,
  renderTemplate,
  TEMPLATE_VARIABLES,
  validateTemplate,
} from "./domain/whatsapp";

vi.mock("server-only", () => ({}));
const { qrFileName, qrPng } = await import("./qr");

/** Lee un QR real a partir del PNG generado (como lo haría la cámara). */
function decode(png: Buffer): string | null {
  const image = PNG.sync.read(png);
  return jsQR(new Uint8ClampedArray(image.data), image.width, image.height)?.data ?? null;
}

const values = { grupo: "Familia Hernández", pases: "4", enlace: "https://getinvite.mx/i/AbCdEfGhIjKlMnOpQrStUvWx", evento: "Boda de Ana y Diego", fecha_limite: "sábado, 15 de mayo de 2027" };

describe("QR", () => {
  it("contiene exactamente la URL (sin datos personales) y es legible", async () => {
    const png = await qrPng(values.enlace);
    expect(png.subarray(1, 4).toString("ascii")).toBe("PNG");
    expect(PNG.sync.read(png).width).toBeGreaterThanOrEqual(512);
    expect(decode(png)).toBe(values.enlace);
  });

  it("un enlace regenerado produce otro QR (el anterior ya no corresponde)", async () => {
    const before = decode(await qrPng(values.enlace));
    const after = decode(await qrPng("https://getinvite.mx/i/ZzYyXxWwVvUuTtSsRrQqPpOo"));
    expect(after).not.toBe(before);
  });

  it("nombre de archivo seguro", () => {
    expect(qrFileName("Familia Hernández López")).toBe("qr-familia-hernandez-lopez.png");
    expect(qrFileName("../../etc/passwd")).toBe("qr-etc-passwd.png");
    expect(qrFileName("🎉")).toBe("qr-invitacion.png");
  });
});

describe("plantilla de WhatsApp", () => {
  it("las plantillas predeterminadas son válidas y usan solo variables del catálogo", () => {
    for (const template of Object.values(DEFAULT_TEMPLATES)) expect(validateTemplate(template)).toEqual([]);
  });

  it("exige {enlace}, rechaza variables desconocidas y textos largos", () => {
    expect(validateTemplate("Hola {grupo}")).toContain("El mensaje debe incluir {enlace}.");
    expect(validateTemplate("Hola {nombre} {enlace} {telefono}").join(" ")).toMatch(/Variables no válidas: \{nombre\}, \{telefono\}/);
    expect(validateTemplate(`${"a".repeat(1000)}{enlace}`).join(" ")).toMatch(/como máximo 1000/);
    expect(validateTemplate("   ")).toContain("Escribe el mensaje.");
  });

  it("sustituye todas las variables", () => {
    const text = renderTemplate(TEMPLATE_VARIABLES.map((name) => `{${name}}`).join("|"), values);
    expect(text).toBe(`${values.grupo}|4|${values.enlace}|${values.evento}|${values.fecha_limite}`);
    expect(renderTemplate("Hola {grupo} {otra}", values)).toBe("Hola Familia Hernández {otra}");
  });
});

describe("enlace wa.me", () => {
  it("con teléfono abre la conversación; sin teléfono, el selector", () => {
    expect(buildWhatsAppUrl("+525512345678", "Hola")).toBe("https://wa.me/525512345678?text=Hola");
    expect(buildWhatsAppUrl(null, "Hola")).toBe("https://wa.me/?text=Hola");
  });

  it("codifica el texto (acentos, saltos de línea, & y #)", () => {
    const url = buildWhatsAppUrl(null, "¡Hola!\nA & B #1 https://x.mx/i/a?b=c");
    expect(url).toBe(`https://wa.me/?text=${encodeURIComponent("¡Hola!\nA & B #1 https://x.mx/i/a?b=c")}`);
    expect(decodeURIComponent(url.split("text=")[1]!)).toContain("\n");
  });

  it("mensaje del enlace público", () => {
    expect(publicShareText("Boda de Ana", "https://x.mx/e/ana")).toContain("https://x.mx/e/ana");
  });
});
