import { describe, expect, it } from "vitest";
import { CSV_TEMPLATE, decodeUtf8, parseGuestCsv } from "./csv";
import { cleanName, findHomonyms, firstDuplicate, nameKey } from "./names";
import { formatPhone, toE164 } from "./phone";

const EMPTY = { groupNames: [], guests: [], passesUsed: 0 };

describe("nombres", () => {
  it("compara sin mayúsculas, acentos ni espacios extra", () => {
    expect(nameKey("  José   PÉREZ  Núñez ")).toBe("jose perez nunez");
    expect(nameKey("Óscar")).toBe(nameKey("oscar"));
    expect(cleanName("  Ana   María ")).toBe("Ana María");
  });

  it("detecta duplicados en una lista", () => {
    expect(firstDuplicate(["Ana Ruiz", "Luis", "ana  ruíz"])).toBe("ana ruíz");
    expect(firstDuplicate(["Ana", "Ana María"])).toBeNull();
  });

  it("homónimos solo en OTROS grupos", () => {
    const existing = [
      { id: "1", name: "Roberto Hernández", groupId: "g1", groupName: "Familia Hernández" },
      { id: "2", name: "roberto hernandez", groupId: "g2", groupName: "Familia López" },
    ];
    const result = findHomonyms([{ name: "Roberto Hernández", groupId: "g1" }], existing);
    expect(result.get("Roberto Hernández")?.map((ref) => ref.groupName)).toEqual(["Familia López"]);
    expect(findHomonyms([{ name: "Otra Persona", groupId: null }], existing).size).toBe(0);
  });
});

describe("teléfono E.164 (+52 por defecto)", () => {
  it("normaliza formatos comunes", () => {
    expect(toE164("55 1234 5678")).toBe("+525512345678");
    expect(toE164("(55) 1234-5678")).toBe("+525512345678");
    expect(toE164("52 55 1234 5678")).toBe("+525512345678");
    expect(toE164("+1 415 555 0100")).toBe("+14155550100");
    expect(toE164("")).toBeUndefined();
  });

  it("rechaza valores inválidos", () => {
    expect(toE164("12345")).toBeNull();
    expect(toE164("55-ABCD-5678")).toBeNull();
    expect(toE164("+0 555 1234")).toBeNull();
  });

  it("formatea para México", () => {
    expect(formatPhone("+525512345678")).toBe("+52 55 1234 5678");
    expect(formatPhone("+14155550100")).toBe("+14155550100");
  });
});

describe("CSV de invitados", () => {
  it("la plantilla oficial es válida", () => {
    const result = parseGuestCsv(CSV_TEMPLATE, EMPTY);
    expect(result.errors).toEqual([]);
    expect(result.totals).toEqual({ groups: 3, guests: 4, passes: 8 });
    const hernandez = result.groups[0]!;
    expect(hernandez).toMatchObject({ name: "Familia Hernández López", passes: 4, phone: "+525512345678", label: "Novia" });
    expect(hernandez.guests).toEqual([
      { fullName: "Roberto Hernández", isChild: false, isPrimary: true },
      { fullName: "Lucía López", isChild: false, isPrimary: false },
      { fullName: "Diego Hernández", isChild: true, isPrimary: false },
    ]);
    expect(result.groups[2]).toMatchObject({ name: "Familia Soto", guests: [] });
  });

  it("acepta punto y coma (Excel es-MX), BOM y encabezados con acentos/mayúsculas", () => {
    const csv = "﻿Grupo;Pases;Invitado;Niño;Teléfono\nFamilia Ruiz;2;Ana Ruiz;;\nfamilia RUIZ;2;Luis Ruiz;Sí;";
    const result = parseGuestCsv(csv.replace(/^﻿/, ""), EMPTY);
    expect(result.errors).toEqual([]);
    expect(result.groups).toHaveLength(1);
    expect(result.groups[0]!.guests[1]).toMatchObject({ fullName: "Luis Ruiz", isChild: true });
  });

  it("errores por fila con el número de fila del archivo", () => {
    const csv = [
      "grupo,pases,invitado",
      "Familia A,2,Uno Uno",
      "",
      "Familia A,3,Dos Dos",
      "X,25,",
      "Familia B,1,Tres Tres",
      "Familia B,1,Cuatro Cuatro",
      "Familia C,2,Ana",
      "Familia C,2,ANA",
    ].join("\n");
    const result = parseGuestCsv(csv, EMPTY);
    expect(result.groups).toEqual([]);
    const byRow = Object.fromEntries(result.errors.map((error) => [error.row, error.message]));
    expect(byRow[4]).toMatch(/no coinciden/);
    expect(byRow[5]).toMatch(/grupo debe tener de 2 a 100.*pases deben ser un número de 1 a 20/);
    expect(byRow[6]).toMatch(/son menos que los invitados del grupo “Familia B” \(2\)/);
    expect(byRow[9]).toMatch(/repetido en el grupo/);
  });

  it("valida principal único, niño solo con invitado y teléfono", () => {
    const csv = [
      "grupo,pases,invitado,nino,principal,telefono",
      "Fam X,3,Uno Uno,,si,",
      "Fam X,3,Dos Dos,,si,",
      "Fam Y,2,,si,,",
      "Fam Z,2,Tres Tres,quizá,,123",
    ].join("\n");
    const messages = parseGuestCsv(csv, EMPTY).errors.map((error) => `${error.row}: ${error.message}`);
    expect(messages.some((m) => m.startsWith("3:") && m.includes("ya tiene un invitado principal"))).toBe(true);
    expect(messages.some((m) => m.startsWith("4:") && m.includes("solo en filas con invitado"))).toBe(true);
    expect(messages.some((m) => m.startsWith("5:") && m.includes("“nino”") && m.includes("teléfono"))).toBe(true);
  });

  it("columnas obligatorias, archivo vacío y límite de filas", () => {
    expect(parseGuestCsv("nombre,invitado\nA,B", EMPTY).errors[0]?.message).toMatch(/Falta la columna “grupo” y “pases”/);
    expect(parseGuestCsv("", EMPTY).errors[0]?.message).toMatch(/vacío/);
    expect(parseGuestCsv("grupo,pases\n", EMPTY).errors[0]?.message).toMatch(/no tiene filas/);
    const big = ["grupo,pases", ...Array.from({ length: 1001 }, (_, i) => `G${i},1`)].join("\n");
    expect(parseGuestCsv(big, EMPTY).errors[0]?.message).toMatch(/máximo es 1000/);
  });

  it("respeta el límite de 1000 pases del evento", () => {
    const result = parseGuestCsv("grupo,pases\nFamilia Grande,20", { ...EMPTY, passesUsed: 990 });
    expect(result.errors[0]).toMatchObject({ row: null });
    expect(result.errors[0]?.message).toMatch(/1010 pases; el máximo es 1000/);
  });

  it("advierte (sin bloquear) grupos e invitados con nombres existentes", () => {
    const result = parseGuestCsv("grupo,pases,invitado\nFamilia López,2,Roberto Hernández\nOtros,1,roberto hernandez", {
      groupNames: ["familia lopez"],
      guests: [{ name: "Roberto Hernández", groupName: "Familia Hernández" }],
      passesUsed: 0,
    });
    expect(result.errors).toEqual([]);
    expect(result.groups).toHaveLength(2);
    expect(result.warnings.join(" ")).toMatch(/mismo nombre que un grupo existente/);
    expect(result.warnings.join(" ")).toMatch(/ya está en “Familia Hernández”/);
    expect(result.warnings.join(" ")).toMatch(/aparece en más de un grupo del archivo/);
  });

  it("ignora columnas desconocidas con aviso; protege contra filas de fórmula como texto", () => {
    const result = parseGuestCsv("grupo,pases,invitado,mesa\n=HYPERLINK(1),1,Ana Ruiz,4", EMPTY);
    expect(result.errors).toEqual([]);
    expect(result.groups[0]!.name).toBe("=HYPERLINK(1)");
    expect(result.warnings[0]).toMatch(/Se ignorarán las columnas: mesa/);
  });

  it("solo UTF-8", () => {
    expect(decodeUtf8(new TextEncoder().encode("﻿grupo,pases"))).toBe("grupo,pases");
    expect(decodeUtf8(new Uint8Array([0x67, 0xf1, 0x6f]))).toBeNull(); // "gño" en Latin-1
  });
});
