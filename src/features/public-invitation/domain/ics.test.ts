import { describe, expect, it } from "vitest";
import { buildEventIcs, eventEnd, foldLine, icsFileName, icsText } from "./ics";

const base = {
  uid: "boda-ana@getinvite.test",
  title: "Ana & Luis",
  startsAt: "2027-06-15T00:00:00Z", // 18:00 en Ciudad de México (UTC−6)
  startsAtLocal: "2027-06-14T18:00",
  scheduleLocal: [],
  location: { name: "Jardín Las Flores", address: "Av. Siempre Viva 123, Coyoacán" },
  url: "https://getinvite.test/e/boda-ana",
  productName: "getinvite",
  now: new Date("2027-01-02T03:04:05.678Z"),
};

describe("archivo de calendario (.ics)", () => {
  it("genera un VEVENT en UTC con CRLF y solo datos públicos", () => {
    const ics = buildEventIcs(base);
    expect(ics.endsWith("\r\n")).toBe(true);
    expect(ics.split("\r\n").filter((line) => line && !line.startsWith(" ")).every((line) => /^[A-Z-]+[:;]/.test(line))).toBe(true);
    const unfolded = ics.replace(/\r\n /g, "");
    expect(unfolded).toContain("BEGIN:VCALENDAR\r\nVERSION:2.0\r\n");
    expect(unfolded).toContain("UID:boda-ana@getinvite.test\r\n");
    expect(unfolded).toContain("DTSTAMP:20270102T030405Z\r\n");
    expect(unfolded).toContain("DTSTART:20270615T000000Z\r\n");
    expect(unfolded).toContain("DTEND:20270615T050000Z\r\n");
    expect(unfolded).toContain("SUMMARY:Ana & Luis\r\n");
    expect(unfolded).toContain("LOCATION:Jardín Las Flores\\, Av. Siempre Viva 123\\, Coyoacán\r\n");
    expect(unfolded).toContain("DESCRIPTION:Invitación: https://getinvite.test/e/boda-ana\r\n");
    expect(unfolded).toContain("URL:https://getinvite.test/e/boda-ana\r\n");
    expect(unfolded).not.toContain("/i/");
  });

  it("omite la ubicación si no hay", () => {
    expect(buildEventIcs({ ...base, location: null })).not.toContain("LOCATION:");
  });

  it("el fin sigue al programa: última actividad + 2 h, o inicio + 5 h", () => {
    const end = (schedule: string[]) => eventEnd(base.startsAt, base.startsAtLocal, schedule).toISOString();
    expect(end([])).toBe("2027-06-15T05:00:00.000Z");
    expect(end(["2027-06-14T19:00", "2027-06-15T01:30"])).toBe("2027-06-15T09:30:00.000Z");
    // Actividades anteriores al inicio, absurdas o inválidas → predeterminado.
    expect(end(["2027-06-14T12:00"])).toBe("2027-06-15T05:00:00.000Z");
    expect(end(["2027-06-16T18:00"])).toBe("2027-06-15T05:00:00.000Z");
    expect(end(["no es fecha"])).toBe("2027-06-15T05:00:00.000Z");
  });

  it("escapa texto y pliega a 75 octetos sin partir caracteres", () => {
    expect(icsText("a;b,c\\d\r\ne")).toBe("a\\;b\\,c\\\\d\\ne");
    const long = `SUMMARY:${"ñ".repeat(60)}`;
    const folded = foldLine(long);
    const lines = folded.split("\r\n");
    expect(lines.length).toBeGreaterThan(1);
    for (const line of lines) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
    expect(lines.slice(1).every((line) => line.startsWith(" "))).toBe(true);
    expect(folded.replace(/\r\n /g, "")).toBe(long);
    expect(foldLine("corta")).toBe("corta");
  });

  it("nombre de archivo seguro", () => {
    expect(icsFileName("boda-ana-y-luis")).toBe("boda-ana-y-luis.ics");
    expect(icsFileName("../x")).toBe("x.ics");
    expect(icsFileName("")).toBe("evento.ics");
  });
});
