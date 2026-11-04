/**
 * Suscripción unitaria por evento (ADR-032): la vigencia vence al final del día
 * elegido en la zona horaria del evento. Por defecto (SA-03), 30 días después
 * de la fecha del evento.
 */

export const DEFAULT_DAYS_AFTER_EVENT = 30;

/** "2027-06-14" + 30 días → "2027-07-14" (aritmética de calendario, sin zonas). */
export function addDays(date: string, days: number): string {
  const [y, m, d] = date.split("-").map(Number);
  const value = new Date(Date.UTC(y!, m! - 1, d! + days));
  return value.toISOString().slice(0, 10);
}

export function defaultSubscriptionEnd(eventDateLocal: string): string {
  return addDays(eventDateLocal.slice(0, 10), DEFAULT_DAYS_AFTER_EVENT);
}

/** Desfase de la zona horaria para esa fecha ("-06:00", "+00:00"). */
function zoneOffset(date: string, timeZone: string): string {
  const name =
    new Intl.DateTimeFormat("en-US", { timeZone, timeZoneName: "longOffset" })
      .formatToParts(new Date(`${date}T12:00:00Z`))
      .find((part) => part.type === "timeZoneName")?.value ?? "GMT";
  const offset = name.replace("GMT", "");
  return offset === "" ? "+00:00" : offset;
}

/** Instante ISO del final del día (23:59:59) en la zona del evento. */
export function endOfDayInZone(date: string, timeZone: string): string {
  return `${date}T23:59:59${zoneOffset(date, timeZone)}`;
}

export type SubscriptionStatus = "none" | "active" | "expired" | "cancelled";

export function subscriptionStatus(
  sub: { isEnabled: boolean; enabledUntil: string | null; hasHistory: boolean },
  now: Date = new Date(),
): SubscriptionStatus {
  if (sub.isEnabled) return sub.enabledUntil && new Date(sub.enabledUntil) <= now ? "expired" : "active";
  return sub.hasHistory ? "cancelled" : "none";
}
