import { describe, expect, it } from "vitest";
import { buildActivity, dietaryFromSnapshot, groupByDay, matchesFilter, parseActivityFilter, type ResponseRow } from "./activity";

const TZ = "America/Mexico_City";

function row(overrides: Partial<ResponseRow> = {}): ResponseRow {
  return {
    id: "r1",
    groupId: "g1",
    groupName: "Familia Pérez",
    passes: 3,
    createdAt: "2027-01-14T20:05:00Z",
    source: "guest",
    attending: 2,
    declined: 1,
    message: null,
    snapshot: [],
    ...overrides,
  };
}

describe("actividad de confirmaciones (P-14)", () => {
  it("resume la respuesta según asistentes y pases", () => {
    const [a, b, c] = buildActivity([
      row({ id: "a" }),
      row({ id: "b", groupId: "g2", attending: 0, declined: 2 }),
      row({ id: "c", groupId: "g3", passes: 1, attending: 1, declined: 0 }),
    ]);
    expect(a?.summary).toBe("confirmó 2 de 3 lugares");
    expect(b?.summary).toBe("no asistirá");
    expect(c?.summary).toBe("confirmó 1 de 1 lugar");
  });

  it("marca como actualización las respuestas con una anterior del mismo grupo", () => {
    const entries = buildActivity([
      row({ id: "nueva", createdAt: "2027-01-15T10:00:00Z" }),
      row({ id: "otro", groupId: "g2" }),
      row({ id: "primera", createdAt: "2027-01-14T10:00:00Z" }),
    ]);
    expect(entries.map((entry) => [entry.id, entry.isUpdate])).toEqual([
      ["nueva", true],
      ["otro", false],
      ["primera", false],
    ]);
  });

  it("restricciones solo de quienes asisten; instantánea dañada se ignora", () => {
    const snapshot = [
      { name: "Lucía", kind: "named", status: "attending", dietaryNotes: " Vegetariana " },
      { name: "Juan", kind: "named", status: "declined", dietaryNotes: "Sin gluten" },
      { name: "Ana", kind: "companion", status: "attending", dietaryNotes: null },
    ];
    expect(dietaryFromSnapshot(snapshot)).toEqual([{ name: "Lucía", notes: "Vegetariana" }]);
    expect(dietaryFromSnapshot({ no: "lista" })).toEqual([]);
    expect(dietaryFromSnapshot(null)).toEqual([]);
  });

  it("filtros: con mensaje y con restricciones", () => {
    const [plain, withMessage, withDiet, blank] = buildActivity([
      row({ id: "1", groupId: "a" }),
      row({ id: "2", groupId: "b", message: "¡Ahí estaremos!" }),
      row({ id: "3", groupId: "c", snapshot: [{ name: "Lucía", status: "attending", dietaryNotes: "Vegana" }] }),
      row({ id: "4", groupId: "d", message: "   " }),
    ]);
    expect([plain, withMessage, withDiet, blank].map((entry) => matchesFilter(entry!, "mensaje"))).toEqual([false, true, false, false]);
    expect([plain, withMessage, withDiet, blank].map((entry) => matchesFilter(entry!, "restricciones"))).toEqual([false, false, true, false]);
    expect(matchesFilter(plain!, "todas")).toBe(true);
    expect(parseActivityFilter("mensaje")).toBe("mensaje");
    expect(parseActivityFilter("<script>")).toBe("todas");
    expect(parseActivityFilter(["mensaje"])).toBe("todas");
  });

  it("agrupa por día en la zona del evento: hoy, ayer y fecha", () => {
    const now = new Date("2027-01-15T18:00:00Z"); // 12:00 en Ciudad de México
    const days = groupByDay(
      buildActivity([
        row({ id: "hoy", groupId: "a", createdAt: "2027-01-15T15:30:00Z" }),
        // 05:30 UTC del 15 = 23:30 del 14 en México → "Ayer"
        row({ id: "ayer", groupId: "b", createdAt: "2027-01-15T05:30:00Z" }),
        row({ id: "antes", groupId: "c", createdAt: "2027-01-10T18:00:00Z" }),
      ]),
      TZ,
      now,
    );
    expect(days.map((day) => day.label)).toEqual(["Hoy", "Ayer", "Domingo, 10 de enero de 2027"]);
    expect(days[0]?.entries[0]?.time).toBe("09:30");
    expect(days[1]?.entries[0]?.time).toBe("23:30");
  });
});
