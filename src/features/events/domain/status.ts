/**
 * Estados del evento y requisitos de publicación (RN-11, RN-13).
 * La base es la autoridad (trigger `events_before_write`); esto solo prepara la UI.
 */
export type EventStatus = "draft" | "published" | "paused" | "archived";
export type EventTypeId = "wedding" | "xv";

export const EVENT_TYPE_LABELS: Record<EventTypeId, string> = {
  wedding: "Boda",
  xv: "XV años",
};

export const STATUS_LABELS: Record<EventStatus, string> = {
  draft: "Borrador",
  published: "Publicado",
  paused: "Pausado",
  archived: "Archivado",
};

export type StatusAction = "publish" | "pause" | "resume" | "archive";

/** Transiciones permitidas por la base (trigger) para cada estado. */
export function allowedActions(status: EventStatus): StatusAction[] {
  switch (status) {
    case "draft":
      return ["publish", "archive"];
    case "published":
      return ["pause", "archive"];
    case "paused":
      return ["resume", "archive"];
    case "archived":
      return [];
  }
}

export const ACTION_TARGET: Record<StatusAction, EventStatus> = {
  publish: "published",
  pause: "paused",
  resume: "published",
  archive: "archived",
};

export type PublishRequirement = "template" | "location" | "rsvp_deadline" | "enablement";

export const REQUIREMENT_LABELS: Record<PublishRequirement, string> = {
  template: "Elegir el diseño de la invitación",
  location: "Agregar al menos una ubicación",
  rsvp_deadline: "Definir la fecha límite para confirmar",
  enablement: "Activación de tu evento por el equipo de getinvite",
};

export type ChecklistInput = {
  templateId: string | null;
  locationsCount: number;
  rsvpDeadline: string | null;
  rsvpSectionVisible: boolean;
  enablementActive: boolean;
};

/** Lista de verificación de publicación (mismas reglas que el trigger). */
export function publishChecklist(input: ChecklistInput): { requirement: PublishRequirement; done: boolean }[] {
  const items: { requirement: PublishRequirement; done: boolean }[] = [
    { requirement: "template", done: Boolean(input.templateId) },
    { requirement: "location", done: input.locationsCount > 0 },
  ];
  if (input.rsvpSectionVisible) {
    items.push({ requirement: "rsvp_deadline", done: Boolean(input.rsvpDeadline) });
  }
  items.push({ requirement: "enablement", done: input.enablementActive });
  return items;
}

/** Interpreta el detalle "template,location,…" del error PUBLISH_REQUIREMENTS. */
export function parseMissingRequirements(detail: string | null | undefined): PublishRequirement[] {
  const known = new Set<PublishRequirement>(["template", "location", "rsvp_deadline", "enablement"]);
  return (detail ?? "")
    .split(",")
    .map((item) => item.trim())
    .filter((item): item is PublishRequirement => known.has(item as PublishRequirement));
}
