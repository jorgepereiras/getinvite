/**
 * Archivo de calendario del evento (UX-04, RFC 5545). Solo datos públicos de la
 * invitación: título de portada, inicio, primera ubicación y enlace general.
 * Nunca datos de un grupo ni del enlace personal.
 */
export type CalendarEventInput = {
  /** Identificador estable (mismo evento → mismo UID: el calendario lo actualiza en vez de duplicarlo). */
  uid: string;
  title: string;
  /** Inicio en UTC (ISO 8601). */
  startsAt: string;
  /** Inicio en hora de pared del evento ("YYYY-MM-DDTHH:MM"). */
  startsAtLocal: string;
  /** Horas de pared del programa ("YYYY-MM-DDTHH:MM"): la última define el fin. */
  scheduleLocal: string[];
  location: { name: string; address: string } | null;
  url: string;
  productName: string;
  now: Date;
};

const HOUR = 60 * 60 * 1000;
/** Duración cuando el programa no indica otra cosa. */
export const DEFAULT_DURATION_HOURS = 5;
/** Tiempo que se suma a la última actividad del programa. */
const AFTER_LAST_ITEM_HOURS = 2;
const MAX_DURATION_HOURS = 24;

/** "YYYY-MM-DDTHH:MM" como si fuera UTC: sirve para restar horas de pared. */
function wallClockMs(value: string): number {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(value);
  if (!match) return Number.NaN;
  const [, y, mo, d, h, mi] = match.map(Number) as [number, number, number, number, number, number];
  return Date.UTC(y, mo - 1, d, h, mi);
}

/**
 * Fin del evento: 2 h después de la última actividad del programa (si es
 * posterior al inicio y dentro de 24 h); si no, inicio + 5 h.
 */
export function eventEnd(startsAt: string, startsAtLocal: string, scheduleLocal: string[]): Date {
  const start = new Date(startsAt).getTime();
  const startWall = wallClockMs(startsAtLocal);
  const lastWall = Math.max(...scheduleLocal.map(wallClockMs).filter((value) => !Number.isNaN(value)));
  const offsetHours = (lastWall - startWall) / HOUR;
  if (Number.isFinite(offsetHours) && offsetHours >= 0 && offsetHours + AFTER_LAST_ITEM_HOURS <= MAX_DURATION_HOURS) {
    return new Date(start + (offsetHours + AFTER_LAST_ITEM_HOURS) * HOUR);
  }
  return new Date(start + DEFAULT_DURATION_HOURS * HOUR);
}

/** 20270614T230000Z */
export function icsDate(date: Date): string {
  return date.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}

/** Escapa un valor TEXT (RFC 5545 §3.3.11). */
export function icsText(value: string): string {
  return value
    .replace(/\r\n?/g, "\n")
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\n/g, "\\n");
}

/** Pliega líneas a 75 octetos sin partir caracteres UTF-8 (RFC 5545 §3.1). */
export function foldLine(line: string): string {
  const encoder = new TextEncoder();
  const parts: string[] = [];
  let current = "";
  let size = 0;
  for (const char of line) {
    const bytes = encoder.encode(char).length;
    // La primera línea admite 75 octetos; las siguientes, 74 (más el espacio inicial).
    const limit = parts.length === 0 ? 75 : 74;
    if (size + bytes > limit) {
      parts.push(current);
      current = "";
      size = 0;
    }
    current += char;
    size += bytes;
  }
  parts.push(current);
  return parts.join("\r\n ");
}

export function buildEventIcs(input: CalendarEventInput): string {
  const start = new Date(input.startsAt);
  const end = eventEnd(input.startsAt, input.startsAtLocal, input.scheduleLocal);
  const location = input.location ? [input.location.name, input.location.address].filter(Boolean).join(", ") : null;
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    `PRODID:-//${icsText(input.productName)}//Invitaciones//ES`,
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${icsText(input.uid)}`,
    `DTSTAMP:${icsDate(input.now)}`,
    `DTSTART:${icsDate(start)}`,
    `DTEND:${icsDate(end)}`,
    `SUMMARY:${icsText(input.title)}`,
    ...(location ? [`LOCATION:${icsText(location)}`] : []),
    `DESCRIPTION:${icsText(`Invitación: ${input.url}`)}`,
    `URL:${input.url}`,
    "STATUS:CONFIRMED",
    "TRANSP:OPAQUE",
    "END:VEVENT",
    "END:VCALENDAR",
  ];
  return `${lines.map(foldLine).join("\r\n")}\r\n`;
}

/** Nombre de archivo seguro: "boda-ana-y-luis.ics". */
export function icsFileName(slug: string): string {
  return `${slug.replace(/[^a-z0-9-]/g, "") || "evento"}.ics`;
}
