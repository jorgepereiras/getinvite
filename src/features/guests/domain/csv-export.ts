import Papa from "papaparse";
import { nowInZone } from "@/features/events/domain/datetime";
import { formatPhone } from "./phone";

/**
 * Exportación CSV de invitados y confirmaciones (S-13). Código puro: recibe
 * los grupos ya leídos del evento verificado y devuelve el texto del archivo.
 *
 * - Una fila por invitado (nominal o acompañante). Un grupo sin invitados
 *   aparece en una fila con "Invitado" vacío, para no perder sus pases.
 * - UTF-8 con BOM para que Excel muestre bien los acentos.
 * - Protección contra inyección de fórmulas (CSV injection): se antepone `'` a
 *   las celdas que empiezan con `=`, `@`, tabulador o retorno, y a las que
 *   empiezan con `+`/`-` salvo que sean solo un número o teléfono.
 * - No incluye enlaces personales ni notas internas (S-13 pide invitados y
 *   confirmaciones; los enlaces son credenciales de acceso).
 */

export type ExportGuest = {
  fullName: string;
  kind: "named" | "companion";
  isChild: boolean;
  isPrimary: boolean;
  rsvpStatus: "pending" | "attending" | "declined";
  dietaryNotes: string | null;
  respondedAt: string | null;
  responseSource: "guest" | "organizer" | "open_rsvp" | null;
};

export type ExportGroup = {
  name: string;
  label: string | null;
  phone: string | null;
  passes: number;
  sentAt: string | null;
  firstOpenedAt: string | null;
  /** Último mensaje que dejó el grupo al confirmar, si lo hay. */
  lastMessage: string | null;
  guests: ExportGuest[];
};

export const EXPORT_COLUMNS = [
  "Grupo",
  "Etiqueta",
  "Teléfono",
  "Pases",
  "Invitado",
  "Tipo",
  "Niño/a",
  "Principal",
  "Estado",
  "Restricciones alimentarias",
  "Respondió el",
  "Respondido por",
  "Enviado",
  "Abierto",
  "Mensaje del grupo",
] as const;

const STATUS = { pending: "Pendiente", attending: "Confirmado", declined: "No asiste" } as const;
const SOURCE = { guest: "Invitado", organizer: "Organizador", open_rsvp: "Confirmación abierta" } as const;
const KIND = { named: "Nominal", companion: "Acompañante" } as const;

/** Celdas que una hoja de cálculo interpretaría como fórmula. */
export const FORMULA_PREFIX = /^[=@\t\r]|^[+-](?![\d\s().]*$)/;

/** Instante ISO → "AAAA-MM-DD HH:mm" en la zona del evento (como el resto del panel). */
function localDateTime(iso: string | null, timezone: string): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return nowInZone(timezone, date).replace("T", " ");
}

export function buildGuestExportCsv(groups: readonly ExportGroup[], timezone: string): string {
  const rows: string[][] = [];
  for (const group of groups) {
    const base = [group.name, group.label ?? "", group.phone ? formatPhone(group.phone) : "", String(group.passes)];
    const tail = [localDateTime(group.sentAt, timezone), localDateTime(group.firstOpenedAt, timezone), group.lastMessage ?? ""];
    if (group.guests.length === 0) {
      rows.push([...base, "", "", "", "", "", "", "", "", ...tail]);
      continue;
    }
    for (const guest of group.guests) {
      rows.push([
        ...base,
        guest.fullName,
        KIND[guest.kind],
        guest.isChild ? "Sí" : "",
        guest.isPrimary ? "Sí" : "",
        STATUS[guest.rsvpStatus],
        guest.dietaryNotes ?? "",
        localDateTime(guest.respondedAt, timezone),
        guest.responseSource ? SOURCE[guest.responseSource] : "",
        ...tail,
      ]);
    }
  }
  const csv = Papa.unparse(
    { fields: [...EXPORT_COLUMNS], data: rows },
    { escapeFormulae: FORMULA_PREFIX, newline: "\r\n", quotes: false },
  );
  return `﻿${csv}\r\n`;
}

/** Nombre de archivo seguro: "invitados-{evento}-{AAAA-MM-DD}.csv". */
export function exportFileName(eventName: string, today: string): string {
  const slug = eventName
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  return `invitados-${slug || "evento"}-${today}.csv`;
}
