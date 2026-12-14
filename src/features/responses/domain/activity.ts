import { z } from "zod";
import { nowInZone } from "@/features/events/domain/datetime";

/**
 * Actividad de confirmaciones (P-14, UF-A6). Código puro: recibe el historial
 * `rsvp_responses` del evento (más reciente primero) y produce las tarjetas,
 * los filtros y la agrupación por día en la zona horaria del evento.
 */

export type ResponseSource = "guest" | "organizer" | "open_rsvp";

export type ResponseRow = {
  id: string;
  groupId: string;
  groupName: string;
  passes: number;
  createdAt: string;
  source: ResponseSource;
  attending: number;
  declined: number;
  message: string | null;
  /** Instantánea del grupo al responder (jsonb, ver `apply_group_rsvp`). */
  snapshot: unknown;
};

export type DietaryNote = { name: string; notes: string };

export type ActivityEntry = {
  id: string;
  groupId: string;
  groupName: string;
  createdAt: string;
  source: ResponseSource;
  /** "confirmó 2 de 3 lugares", "no asistirá"… */
  summary: string;
  /** Ya había respondido antes (D-02: puede modificar su respuesta). */
  isUpdate: boolean;
  message: string | null;
  dietary: DietaryNote[];
};

export const ACTIVITY_FILTERS = [
  { id: "todas", label: "Todas" },
  { id: "mensaje", label: "Con mensaje" },
  { id: "restricciones", label: "Con restricciones alimentarias" },
] as const;
export type ActivityFilter = (typeof ACTIVITY_FILTERS)[number]["id"];

export function parseActivityFilter(value: unknown): ActivityFilter {
  return ACTIVITY_FILTERS.some((filter) => filter.id === value) ? (value as ActivityFilter) : "todas";
}

const snapshotSchema = z.array(
  z.object({
    name: z.string(),
    status: z.string(),
    dietaryNotes: z.string().nullable().optional(),
  }),
);

/** Restricciones de quienes asisten, según la instantánea (se ignora si está dañada). */
export function dietaryFromSnapshot(snapshot: unknown): DietaryNote[] {
  const parsed = snapshotSchema.safeParse(snapshot);
  if (!parsed.success) return [];
  return parsed.data.flatMap((person) => {
    const notes = person.dietaryNotes?.trim();
    return person.status === "attending" && notes ? [{ name: person.name, notes }] : [];
  });
}

function summarize(row: ResponseRow): string {
  if (row.attending === 0) return "no asistirá";
  const places = row.passes === 1 ? "lugar" : "lugares";
  return `confirmó ${row.attending} de ${Math.max(row.passes, row.attending)} ${places}`;
}

/** Historial (más reciente primero) → entradas; marca las que corrigen una respuesta anterior. */
export function buildActivity(rows: readonly ResponseRow[]): ActivityEntry[] {
  const remaining = new Map<string, number>();
  for (const row of rows) remaining.set(row.groupId, (remaining.get(row.groupId) ?? 0) + 1);
  return rows.map((row) => {
    const left = (remaining.get(row.groupId) ?? 1) - 1;
    remaining.set(row.groupId, left);
    const message = row.message?.trim() ? row.message : null;
    return {
      id: row.id,
      groupId: row.groupId,
      groupName: row.groupName,
      createdAt: row.createdAt,
      source: row.source,
      summary: summarize(row),
      isUpdate: left > 0,
      message,
      dietary: dietaryFromSnapshot(row.snapshot),
    };
  });
}

export function matchesFilter(entry: ActivityEntry, filter: ActivityFilter): boolean {
  if (filter === "mensaje") return entry.message !== null;
  if (filter === "restricciones") return entry.dietary.length > 0;
  return true;
}

export type ActivityDay = { key: string; label: string; entries: (ActivityEntry & { time: string })[] };

const dayFormat = (timezone: string) =>
  new Intl.DateTimeFormat("es-MX", { timeZone: timezone, weekday: "long", day: "numeric", month: "long", year: "numeric" });

/** Agrupa por día local del evento: "Hoy", "Ayer" o la fecha completa. */
export function groupByDay(entries: readonly ActivityEntry[], timezone: string, now: Date = new Date()): ActivityDay[] {
  const today = nowInZone(timezone, now).slice(0, 10);
  const yesterday = nowInZone(timezone, new Date(now.getTime() - 86_400_000)).slice(0, 10);
  const format = dayFormat(timezone);
  const days: ActivityDay[] = [];
  for (const entry of entries) {
    const date = new Date(entry.createdAt);
    const local = nowInZone(timezone, date);
    const key = local.slice(0, 10);
    let day = days.at(-1);
    if (!day || day.key !== key) {
      const label = key === today ? "Hoy" : key === yesterday ? "Ayer" : format.format(date);
      day = { key, label: label.charAt(0).toUpperCase() + label.slice(1), entries: [] };
      days.push(day);
    }
    day.entries.push({ ...entry, time: local.slice(11, 16) });
  }
  return days;
}
