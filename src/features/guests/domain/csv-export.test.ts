import Papa from "papaparse";
import { describe, expect, it } from "vitest";
import { buildGuestExportCsv, EXPORT_COLUMNS, exportFileName, type ExportGroup, type ExportGuest } from "./csv-export";

const TZ = "America/Mexico_City";

function guest(overrides: Partial<ExportGuest> = {}): ExportGuest {
  return {
    fullName: "Lucía López",
    kind: "named",
    isChild: false,
    isPrimary: false,
    rsvpStatus: "pending",
    dietaryNotes: null,
    respondedAt: null,
    responseSource: null,
    ...overrides,
  };
}

function group(overrides: Partial<ExportGroup> = {}): ExportGroup {
  return {
    name: "Familia Hernández López",
    label: "Novia",
    phone: "+525512345678",
    passes: 4,
    sentAt: null,
    firstOpenedAt: null,
    lastMessage: null,
    guests: [guest()],
    ...overrides,
  };
}

/** Lee el CSV como lo haría una hoja de cálculo (sin BOM). */
function parse(csv: string): string[][] {
  expect(csv.startsWith("﻿")).toBe(true);
  return Papa.parse<string[]>(csv.slice(1), { skipEmptyLines: true }).data;
}

describe("exportación CSV de invitados (S-13)", () => {
  it("encabezado fijo y una fila por invitado, con BOM para Excel", () => {
    const rows = parse(
      buildGuestExportCsv(
        [
          group({
            guests: [
              guest({ fullName: "Roberto Hernández", isPrimary: true, rsvpStatus: "attending", respondedAt: "2027-01-14T20:05:00Z", responseSource: "guest" }),
              guest({ fullName: "Diego Hernández", kind: "companion", isChild: true, rsvpStatus: "attending", dietaryNotes: "Vegetariano" }),
            ],
            sentAt: "2027-01-12T18:00:00Z",
            lastMessage: "¡Ahí estaremos!",
          }),
        ],
        TZ,
      ),
    );
    expect(rows[0]).toEqual([...EXPORT_COLUMNS]);
    expect(rows).toHaveLength(3);
    expect(rows[1]).toEqual([
      "Familia Hernández López",
      "Novia",
      "+52 55 1234 5678",
      "4",
      "Roberto Hernández",
      "Nominal",
      "",
      "Sí",
      "Confirmado",
      "",
      "2027-01-14 14:05",
      "Invitado",
      "2027-01-12 12:00",
      "",
      "¡Ahí estaremos!",
    ]);
    expect(rows[2]?.slice(4, 10)).toEqual(["Diego Hernández", "Acompañante", "Sí", "", "Confirmado", "Vegetariano"]);
  });

  it("un grupo sin invitados conserva su fila (pases sin nombre)", () => {
    const rows = parse(buildGuestExportCsv([group({ name: "Familia Soto", guests: [] })], TZ));
    expect(rows).toHaveLength(2);
    expect(rows[1]?.[0]).toBe("Familia Soto");
    expect(rows[1]?.[4]).toBe("");
  });

  it("sin grupos solo exporta el encabezado", () => {
    expect(parse(buildGuestExportCsv([], TZ))).toEqual([[...EXPORT_COLUMNS]]);
  });

  it("neutraliza fórmulas (CSV injection) sin alterar teléfonos ni números", () => {
    const rows = parse(
      buildGuestExportCsv(
        [
          group({
            name: "=HYPERLINK(\"http://x\")",
            label: "@SUM(A1)",
            lastMessage: "-2+3+cmd|' /C calc'!A0",
            guests: [guest({ fullName: "+Robert", dietaryNotes: "-5" })],
          }),
        ],
        TZ,
      ),
    );
    const row = rows[1] ?? [];
    expect(row[0]).toBe("'=HYPERLINK(\"http://x\")");
    expect(row[1]).toBe("'@SUM(A1)");
    expect(row[2]).toBe("+52 55 1234 5678");
    expect(row[4]).toBe("'+Robert");
    expect(row[9]).toBe("-5");
    expect(row[14]).toBe("'-2+3+cmd|' /C calc'!A0");
  });

  it("respeta comas, comillas y saltos de línea en los textos", () => {
    const message = 'Gracias, "familia"\nLos queremos';
    const rows = parse(buildGuestExportCsv([group({ lastMessage: message })], TZ));
    expect(rows[1]?.[14]).toBe(message);
  });

  it("nombre de archivo sin acentos ni caracteres peligrosos", () => {
    expect(exportFileName('Boda de Ana & José "2027"', "2027-01-20")).toBe("invitados-boda-de-ana-jose-2027-2027-01-20.csv");
    expect(exportFileName("¡¡!!", "2027-01-20")).toBe("invitados-evento-2027-01-20.csv");
  });
});
