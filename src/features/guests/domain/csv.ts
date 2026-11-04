import Papa from "papaparse";
import { cleanName, firstDuplicate, nameKey } from "./names";
import { toE164 } from "./phone";

/**
 * Importación CSV de invitados (D-03, RN-40, ADR-014). Código puro: el servidor
 * lo ejecuta en la vista previa y otra vez al confirmar (no se confía en la
 * vista previa). Formato: docs/architecture/guests.md §5.
 *
 * Una fila por invitado nominal; las filas con el mismo grupo (sin distinguir
 * mayúsculas ni acentos) forman un grupo. Un grupo sin invitados nominales se
 * declara con una fila sin "invitado".
 */

export const CSV_MAX_BYTES = 1024 * 1024;
export const CSV_MAX_ROWS = 1000;
export const EVENT_MAX_PASSES = 1000;
export const GROUP_MAX_PASSES = 20;

export const CSV_COLUMNS = ["grupo", "pases", "invitado", "nino", "principal", "telefono", "etiqueta"] as const;
type Column = (typeof CSV_COLUMNS)[number];
const REQUIRED: Column[] = ["grupo", "pases"];

export { CSV_TEMPLATE } from "./csv-template";

export type ImportGuest = { fullName: string; isChild: boolean; isPrimary: boolean };
export type ImportGroup = {
  name: string;
  passes: number;
  phone?: string;
  label?: string;
  guests: ImportGuest[];
  /** Fila (1 = encabezado) donde aparece el grupo por primera vez. */
  row: number;
};
export type RowError = { row: number | null; message: string };
export type ImportExisting = { groupNames: string[]; guests: { name: string; groupName: string }[]; passesUsed: number };
export type ImportPreview = {
  groups: ImportGroup[];
  errors: RowError[];
  warnings: string[];
  totals: { groups: number; guests: number; passes: number };
};

const TRUE = new Set(["si", "s", "x", "1", "true", "yes", "y"]);
const FALSE = new Set(["", "no", "n", "0", "false"]);

function parseFlag(value: string): boolean | null {
  const key = nameKey(value);
  if (TRUE.has(key)) return true;
  if (FALSE.has(key)) return false;
  return null;
}

/** "Teléfono", "TELEFONO ", "niño", "Niño/a" → clave de columna. */
function columnKey(header: string): string {
  return nameKey(header).replace(/[^a-z]/g, "").replace(/^ninoa$/, "nino");
}

/** Decodifica como UTF-8 estricto (Excel "CSV UTF-8"); null si no lo es. */
export function decodeUtf8(bytes: Uint8Array): string | null {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes).replace(/^﻿/, "");
  } catch {
    return null;
  }
}

function fail(message: string): ImportPreview {
  return { groups: [], errors: [{ row: null, message }], warnings: [], totals: { groups: 0, guests: 0, passes: 0 } };
}

export function parseGuestCsv(text: string, existing: ImportExisting): ImportPreview {
  const parsed = Papa.parse<string[]>(text, { delimiter: "", skipEmptyLines: false });
  const rows = parsed.data;
  const header = rows[0];
  if (!header || header.every((cell) => !cell?.trim())) return fail("El archivo está vacío.");

  const index = new Map<string, number>();
  header.forEach((cell, i) => index.set(columnKey(cell ?? ""), i));
  const missing = REQUIRED.filter((column) => !index.has(column));
  if (missing.length) {
    return fail(`Falta la columna ${missing.map((m) => `“${m}”`).join(" y ")}. Usa la plantilla.`);
  }
  const unknown = header.filter((cell) => cell?.trim() && !CSV_COLUMNS.includes(columnKey(cell) as Column));

  const dataRows = rows
    .map((cells, i) => ({ cells, row: i + 1 }))
    .slice(1)
    .filter(({ cells }) => cells.some((cell) => cell?.trim()));
  if (dataRows.length === 0) return fail("El archivo no tiene filas de invitados.");
  if (dataRows.length > CSV_MAX_ROWS) return fail(`El archivo tiene ${dataRows.length} filas; el máximo es ${CSV_MAX_ROWS}.`);

  const errors: RowError[] = [];
  const groups = new Map<string, ImportGroup>();
  const cell = (cells: string[], column: Column) => {
    const i = index.get(column);
    return i === undefined ? "" : (cells[i] ?? "").trim();
  };

  for (const { cells, row } of dataRows) {
    const rowErrors: string[] = [];
    const groupName = cleanName(cell(cells, "grupo"));
    const passesText = cell(cells, "pases");
    const guestName = cleanName(cell(cells, "invitado"));
    const childText = cell(cells, "nino");
    const primaryText = cell(cells, "principal");
    const phoneText = cell(cells, "telefono");
    const label = cleanName(cell(cells, "etiqueta"));

    if (groupName.length < 2 || groupName.length > 100) rowErrors.push("el grupo debe tener de 2 a 100 caracteres");
    const passes = /^\d+$/.test(passesText) ? Number(passesText) : NaN;
    if (!Number.isInteger(passes) || passes < 1 || passes > GROUP_MAX_PASSES) {
      rowErrors.push(`los pases deben ser un número de 1 a ${GROUP_MAX_PASSES}`);
    }
    if (guestName && (guestName.length < 2 || guestName.length > 100)) rowErrors.push("el invitado debe tener de 2 a 100 caracteres");
    const isChild = parseFlag(childText);
    const isPrimary = parseFlag(primaryText);
    if (isChild === null) rowErrors.push("“nino” debe ser sí o vacío");
    if (isPrimary === null) rowErrors.push("“principal” debe ser sí o vacío");
    if (!guestName && (isChild || isPrimary)) rowErrors.push("marca niño o principal solo en filas con invitado");
    const phone = toE164(phoneText);
    if (phone === null) rowErrors.push("teléfono no válido (10 dígitos o con +código de país)");
    if (label.length > 40) rowErrors.push("la etiqueta admite hasta 40 caracteres");

    if (rowErrors.length) {
      errors.push({ row, message: capitalize(rowErrors.join("; ")) + "." });
      continue;
    }

    const key = nameKey(groupName);
    let group = groups.get(key);
    if (!group) {
      group = { name: groupName, passes, phone: phone ?? undefined, label: label || undefined, guests: [], row };
      groups.set(key, group);
    } else {
      if (group.passes !== passes) {
        errors.push({ row, message: `Los pases (${passes}) no coinciden con los del grupo “${group.name}” en la fila ${group.row} (${group.passes}).` });
        continue;
      }
      if (phone && group.phone && phone !== group.phone) {
        errors.push({ row, message: `El teléfono no coincide con el del grupo “${group.name}” (fila ${group.row}).` });
        continue;
      }
      if (label && group.label && nameKey(label) !== nameKey(group.label)) {
        errors.push({ row, message: `La etiqueta no coincide con la del grupo “${group.name}” (fila ${group.row}).` });
        continue;
      }
      group.phone ??= phone ?? undefined;
      group.label ??= label || undefined;
    }

    if (guestName) {
      if (group.guests.some((guest) => nameKey(guest.fullName) === nameKey(guestName))) {
        errors.push({ row, message: `“${guestName}” está repetido en el grupo “${group.name}”. Si son dos personas, distínguelas (p. ej. “${guestName} (hijo)”).` });
        continue;
      }
      if (isPrimary && group.guests.some((guest) => guest.isPrimary)) {
        errors.push({ row, message: `El grupo “${group.name}” ya tiene un invitado principal.` });
        continue;
      }
      group.guests.push({ fullName: guestName, isChild: Boolean(isChild), isPrimary: Boolean(isPrimary) });
    }
  }

  for (const group of groups.values()) {
    if (group.guests.length > group.passes) {
      errors.push({
        row: group.row,
        message: `Los pases (${group.passes}) son menos que los invitados del grupo “${group.name}” (${group.guests.length}).`,
      });
    }
  }

  const list = [...groups.values()];
  const passes = list.reduce((sum, group) => sum + group.passes, 0);
  if (existing.passesUsed + passes > EVENT_MAX_PASSES) {
    errors.push({
      row: null,
      message: `El evento quedaría con ${existing.passesUsed + passes} pases; el máximo es ${EVENT_MAX_PASSES} (ya tiene ${existing.passesUsed}).`,
    });
  }

  const warnings: string[] = [];
  if (unknown.length) warnings.push(`Se ignorarán las columnas: ${unknown.join(", ")}.`);
  const existingGroups = new Set(existing.groupNames.map(nameKey));
  const repeatedGroups = list.filter((group) => existingGroups.has(nameKey(group.name))).map((group) => group.name);
  if (repeatedGroups.length) {
    warnings.push(
      `${repeatedGroups.length === 1 ? "1 grupo tiene" : `${repeatedGroups.length} grupos tienen`} el mismo nombre que un grupo existente (se crearán como grupos nuevos): ${repeatedGroups.join(", ")}.`,
    );
  }
  const existingGuests = new Map(existing.guests.map((guest) => [nameKey(guest.name), guest.groupName]));
  const homonyms = list.flatMap((group) =>
    group.guests
      .filter((guest) => existingGuests.has(nameKey(guest.fullName)))
      .map((guest) => `${guest.fullName} (ya está en “${existingGuests.get(nameKey(guest.fullName))}”)`),
  );
  if (homonyms.length) warnings.push(`Invitados con el mismo nombre que otros ya registrados: ${homonyms.join("; ")}.`);
  const crossGroup = firstDuplicate(list.flatMap((group) => group.guests.map((guest) => guest.fullName)));
  if (crossGroup) warnings.push(`“${crossGroup}” aparece en más de un grupo del archivo.`);

  errors.sort((a, b) => (a.row ?? 0) - (b.row ?? 0));
  return {
    groups: errors.length ? [] : list,
    errors,
    warnings,
    totals: { groups: list.length, guests: list.reduce((sum, group) => sum + group.guests.length, 0), passes },
  };
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}
