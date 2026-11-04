import { describe, expect, it } from "vitest";
import {
  createEventSchema,
  createLocationSchema,
  updateEventGeneralSchema,
  updateRsvpDeadlineSchema,
} from "./schemas";

const EVENT_ID = "6f9619ff-8b86-4d11-b42d-00c04fc964ff";
const nextYear = new Date().getFullYear() + 1;

const validCreate = {
  type: "wedding",
  name: "  Boda   Mariana y Luis ",
  slug: "Boda-Mariana",
  date: `${nextYear}-06-14`,
  time: "18:00",
  timezone: "America/Mexico_City",
  description: "  ",
};

describe("createEventSchema", () => {
  it("normaliza nombre y slug; descripción vacía queda indefinida", () => {
    const result = createEventSchema.parse(validCreate);
    expect(result.name).toBe("Boda Mariana y Luis");
    expect(result.slug).toBe("boda-mariana");
    expect(result.description).toBeUndefined();
  });

  it("no acepta organizationId: el esquema no lo conoce (se toma de la membresía)", () => {
    const result = createEventSchema.parse({ ...validCreate, organizationId: "otra-org" });
    expect("organizationId" in result).toBe(false);
  });

  it("exige fecha futura en la zona del evento", () => {
    const result = createEventSchema.safeParse({ ...validCreate, date: "2020-01-01" });
    expect(result.success).toBe(false);
    if (!result.success) expect(result.error.issues[0]?.path).toEqual(["date"]);
  });

  it.each([
    ["tipo inválido", { type: "bautizo" }],
    ["slug con espacios", { slug: "boda mariana" }],
    ["slug que termina en guion", { slug: "boda-" }],
    ["hora inválida", { time: "25:00" }],
    ["zona inválida", { timezone: "Mars/Base" }],
    ["descripción larga", { description: "x".repeat(501) }],
  ])("rechaza %s", (_name, patch) => {
    expect(createEventSchema.safeParse({ ...validCreate, ...patch }).success).toBe(false);
  });
});

describe("updateEventGeneralSchema", () => {
  it("permite fecha pasada al editar (corrección de errores)", () => {
    const result = updateEventGeneralSchema.safeParse({
      ...validCreate,
      eventId: EVENT_ID,
      version: "3",
      date: "2020-01-01",
    });
    expect(result.success).toBe(true);
  });
});

describe("updateRsvpDeadlineSchema", () => {
  const base = { eventId: EVENT_ID, version: "1", eventStartsAtLocal: `${nextYear}-06-14T18:00:00` };

  it("acepta una fecha límite anterior al evento", () => {
    expect(updateRsvpDeadlineSchema.safeParse({ ...base, deadlineDate: `${nextYear}-05-15`, deadlineTime: "23:59" }).success).toBe(true);
  });

  it("rechaza una fecha límite igual o posterior al inicio (RN-55)", () => {
    expect(updateRsvpDeadlineSchema.safeParse({ ...base, deadlineDate: `${nextYear}-06-14`, deadlineTime: "18:00" }).success).toBe(false);
  });

  it("exige fecha y hora juntas, o ninguna", () => {
    expect(updateRsvpDeadlineSchema.safeParse({ ...base, deadlineDate: `${nextYear}-05-15`, deadlineTime: "" }).success).toBe(false);
    expect(updateRsvpDeadlineSchema.safeParse({ ...base, deadlineDate: "", deadlineTime: "" }).success).toBe(true);
  });
});

describe("createLocationSchema (S-11)", () => {
  const base = { eventId: EVENT_ID, name: "Jardín", address: "Av. Siempre Viva 123" };

  it("acepta enlaces de Google Maps y Waze", () => {
    expect(
      createLocationSchema.safeParse({
        ...base,
        mapsUrl: "https://maps.app.goo.gl/abc123",
        wazeUrl: "https://waze.com/ul?ll=19.4,-99.1",
      }).success,
    ).toBe(true);
  });

  it.each([
    "http://maps.app.goo.gl/abc",
    "https://evil.example/maps",
    "javascript:alert(1)",
  ])("rechaza el enlace de mapas %s", (mapsUrl) => {
    expect(createLocationSchema.safeParse({ ...base, mapsUrl }).success).toBe(false);
  });
});
