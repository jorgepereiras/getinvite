import { describe, expect, it } from "vitest";
import { daysUntil, formatLocal, isValidTimezone, joinLocal, nowInZone, splitLocal } from "./datetime";
import { SLUG_PATTERN, slugify, slugSuggestions } from "./slug";
import { allowedActions, parseMissingRequirements, publishChecklist } from "./status";

describe("slugify", () => {
  it.each([
    ["Boda Mariana & Luis", "boda-mariana-luis"],
    ["  XV Años de Sofía  ", "xv-anos-de-sofia"],
    ["Ñandú—Ñoño!!", "nandu-nono"],
    ["---", ""],
  ])("%s → %s", (input, expected) => {
    expect(slugify(input)).toBe(expected);
  });

  it("recorta a 60 caracteres sin guion final", () => {
    const slug = slugify(`${"a".repeat(59)} b`);
    expect(slug.length).toBeLessThanOrEqual(60);
    expect(slug.endsWith("-")).toBe(false);
  });

  it("las sugerencias son slugs válidos", () => {
    for (const suggestion of slugSuggestions("boda-mariana", 2027)) {
      expect(SLUG_PATTERN.test(suggestion)).toBe(true);
    }
  });
});

describe("fechas de pared y zonas horarias", () => {
  it("valida zonas IANA", () => {
    expect(isValidTimezone("America/Mexico_City")).toBe(true);
    expect(isValidTimezone("Mars/Olympus")).toBe(false);
  });

  it("nowInZone usa la zona indicada", () => {
    const instant = new Date("2027-06-15T00:30:00Z");
    expect(nowInZone("America/Mexico_City", instant)).toBe("2027-06-14T18:30");
    expect(nowInZone("UTC", instant)).toBe("2027-06-15T00:30");
  });

  it("une, separa y compara como texto", () => {
    expect(joinLocal("2027-06-14", "18:00")).toBe("2027-06-14T18:00");
    expect(splitLocal("2027-06-14T18:00:00")).toEqual({ date: "2027-06-14", time: "18:00" });
    expect(splitLocal("2027-06-14 09:05:00")).toEqual({ date: "2027-06-14", time: "09:05" });
    expect("2027-06-14T09:00" < "2027-06-14T18:00").toBe(true);
  });

  it("formatea la fecha de pared sin desplazarla por la zona del servidor", () => {
    expect(formatLocal("2027-06-14T18:00:00")).toBe("lunes, 14 de junio de 2027 · 18:00");
  });

  it("daysUntil", () => {
    const now = new Date("2027-06-10T00:00:00Z");
    expect(daysUntil("2027-06-14T00:00:00Z", now)).toBe(4);
    expect(daysUntil("2027-06-09T00:00:00Z", now)).toBe(-1);
  });
});

describe("estados y publicación", () => {
  it("transiciones permitidas (espejo del trigger)", () => {
    expect(allowedActions("draft")).toEqual(["publish", "archive"]);
    expect(allowedActions("published")).toEqual(["pause", "archive"]);
    expect(allowedActions("paused")).toEqual(["resume", "archive"]);
    expect(allowedActions("archived")).toEqual([]);
  });

  it("checklist omite la fecha límite si la sección de confirmación está oculta", () => {
    const base = { templateId: "romantic", locationsCount: 1, rsvpDeadline: null, enablementActive: true };
    expect(publishChecklist({ ...base, rsvpSectionVisible: true }).find((i) => i.requirement === "rsvp_deadline")?.done).toBe(false);
    expect(publishChecklist({ ...base, rsvpSectionVisible: false }).some((i) => i.requirement === "rsvp_deadline")).toBe(false);
  });

  it("interpreta el detalle de PUBLISH_REQUIREMENTS e ignora valores desconocidos", () => {
    expect(parseMissingRequirements("template,location,x,enablement")).toEqual(["template", "location", "enablement"]);
    expect(parseMissingRequirements(null)).toEqual([]);
  });
});
