import { type MessageKind } from "./whatsapp";

/**
 * A quién le toca cada mensaje (MP+3, ADR-038). Código puro.
 * - Invitación: grupos sin marcar como enviados.
 * - Recordatorio: ya enviados y con algo pendiente; los recordados hace menos de
 *   3 días se apartan.
 * - Aviso de cambio: ya enviados, salvo los que respondieron que nadie asistirá.
 */
export const REMINDER_PAUSE_DAYS = 3;

export type MessageGroup = {
  sentAt: string | null;
  remindedAt: string | null;
  changeNotifiedAt: string | null;
  rsvpState: "no_response" | "partial" | "responded";
  attendingTotal: number;
};

/** `todo`: falta enviarlo · `done`: ya se envió · null: no le corresponde. */
export type Turn = "todo" | "done" | null;

export function turnOf(kind: MessageKind, group: MessageGroup, context: { now: Date; changeNoticeAt: string | null }): Turn {
  if (kind === "invitation") return group.sentAt ? "done" : "todo";
  if (!group.sentAt) return null;
  if (kind === "reminder") {
    if (group.rsvpState === "responded") return null;
    if (!group.remindedAt) return "todo";
    const days = (context.now.getTime() - Date.parse(group.remindedAt)) / 86_400_000;
    return days < REMINDER_PAUSE_DAYS ? "done" : "todo";
  }
  if (!context.changeNoticeAt) return null;
  if (group.rsvpState === "responded" && group.attendingTotal === 0) return null;
  return group.changeNotifiedAt && Date.parse(group.changeNotifiedAt) >= Date.parse(context.changeNoticeAt) ? "done" : "todo";
}

/** Fecha en que se envió ese mensaje por última vez. */
export function lastSentAt(kind: MessageKind, group: MessageGroup): string | null {
  return { invitation: group.sentAt, reminder: group.remindedAt, change: group.changeNotifiedAt }[kind];
}

/** Reparte los grupos. En recordatorios, primero quien lleva más tiempo sin uno. */
export function splitGroups<T extends MessageGroup>(kind: MessageKind, groups: T[], context: { now: Date; changeNoticeAt: string | null }) {
  const todo: T[] = [];
  const done: T[] = [];
  for (const group of groups) {
    const turn = turnOf(kind, group, context);
    if (turn === "todo") todo.push(group);
    if (turn === "done") done.push(group);
  }
  if (kind === "reminder") todo.sort((a, b) => Date.parse(a.remindedAt ?? a.sentAt!) - Date.parse(b.remindedAt ?? b.sentAt!));
  return { todo, done };
}
