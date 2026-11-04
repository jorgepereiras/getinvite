/**
 * Fechas "de pared" en la zona del evento (ADR-017). La conversión a instante UTC
 * la hace PostgreSQL; aquí solo se valida, compara y formatea sin dependencias.
 */

/** Zonas sugeridas primero (mercado inicial México, S-01). */
export const SUGGESTED_TIMEZONES: readonly { id: string; label: string }[] = [
  { id: "America/Mexico_City", label: "Ciudad de México / Centro" },
  { id: "America/Monterrey", label: "Monterrey" },
  { id: "America/Merida", label: "Mérida" },
  { id: "America/Cancun", label: "Cancún / Quintana Roo" },
  { id: "America/Chihuahua", label: "Chihuahua" },
  { id: "America/Mazatlan", label: "Mazatlán / Pacífico" },
  { id: "America/Hermosillo", label: "Hermosillo / Sonora" },
  { id: "America/Tijuana", label: "Tijuana / Noroeste" },
];

export const DEFAULT_TIMEZONE = "America/Mexico_City";

let cachedZones: Set<string> | null = null;

export function isValidTimezone(zone: string): boolean {
  if (!cachedZones) cachedZones = new Set(Intl.supportedValuesOf("timeZone"));
  if (cachedZones.has(zone)) return true;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}

/** Fecha/hora actuales como texto de pared "YYYY-MM-DDTHH:mm" en la zona indicada. */
export function nowInZone(zone: string, now: Date = new Date()): string {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone: zone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(now)
      .map((part) => [part.type, part.value]),
  );
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`;
}

/** Une fecha (YYYY-MM-DD) y hora (HH:mm) en "YYYY-MM-DDTHH:mm" (comparable como texto). */
export function joinLocal(date: string, time: string): string {
  return `${date}T${time}`;
}

/** Separa un timestamp de pared de la base ("2027-06-14T18:00:00" o con espacio). */
export function splitLocal(value: string): { date: string; time: string } {
  const [date = "", rest = ""] = value.replace(" ", "T").split("T");
  return { date, time: rest.slice(0, 5) };
}

/** Formato para el usuario: "sábado 14 de junio de 2027 · 18:00". */
export function formatLocal(value: string): string {
  const { date, time } = splitLocal(value);
  const [y, m, d] = date.split("-").map(Number);
  if (!y || !m || !d) return value;
  // Se formatea como UTC para mostrar exactamente la fecha de pared guardada.
  const day = new Intl.DateTimeFormat("es-MX", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(y, m - 1, d)));
  return time ? `${day} · ${time}` : day;
}

/** Días completos entre ahora y un instante (negativo si ya pasó). */
export function daysUntil(instantIso: string, now: Date = new Date()): number {
  const diff = new Date(instantIso).getTime() - now.getTime();
  return Math.ceil(diff / 86_400_000);
}

export function timezoneLabel(zone: string): string {
  return SUGGESTED_TIMEZONES.find((item) => item.id === zone)?.label ?? zone.replace(/_/g, " ");
}
