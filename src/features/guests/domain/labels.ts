import { type BadgeTone } from "@/components/ui/badge";

/** Estados visibles (RN-47, RN-48). Nunca solo color: siempre texto. */
export const GROUP_STATE: Record<"no_response" | "partial" | "responded", { label: string; tone: BadgeTone }> = {
  no_response: { label: "Sin respuesta", tone: "warning" },
  partial: { label: "Respuesta parcial", tone: "info" },
  responded: { label: "Respondió", tone: "success" },
};

export const GUEST_STATUS: Record<"pending" | "attending" | "declined", { label: string; tone: BadgeTone }> = {
  pending: { label: "Pendiente", tone: "neutral" },
  attending: { label: "Confirmado", tone: "success" },
  declined: { label: "No asiste", tone: "danger" },
};

export function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

/**
 * Acompañantes permitidos (RN-35): pases − invitados con nombre − acompañantes
 * ya registrados. El límite de acompañantes se define con los pases del grupo.
 */
export function freePasses(group: { passes: number; guests: { kind: "named" | "companion" }[] }): number {
  return Math.max(0, group.passes - group.guests.length);
}
