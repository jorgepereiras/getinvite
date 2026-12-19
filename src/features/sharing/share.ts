import { type EventDTO } from "@/features/events/data/queries";
import { formatLocal } from "@/features/events/domain/datetime";
import { publicEnv } from "@/lib/env";
import { buildWhatsAppUrl, DEFAULT_TEMPLATES, publicShareText, renderTemplate, type TemplateValues } from "./domain/whatsapp";

/**
 * Textos y enlaces para compartir (F-15). Se calculan en el servidor con la
 * plantilla del evento (o la predeterminada del tipo).
 */
export function eventTemplate(event: Pick<EventDTO, "type" | "whatsappTemplate">): string {
  return event.whatsappTemplate ?? DEFAULT_TEMPLATES[event.type];
}

export function deadlineLabel(event: Pick<EventDTO, "rsvpDeadlineLocal">): string {
  return event.rsvpDeadlineLocal ? (formatLocal(event.rsvpDeadlineLocal).split(" · ")[0] ?? "") : "la fecha que te indiquen";
}

export function groupWhatsAppUrl(
  event: Pick<EventDTO, "type" | "whatsappTemplate" | "name" | "rsvpDeadlineLocal">,
  group: { name: string; passes: number; phone: string | null; link: string },
  /** Recordatorio o aviso de cambio; sin esto, la invitación. */
  message?: { template: string; change?: string },
): string {
  const text = renderTemplate(message?.template ?? eventTemplate(event), {
    grupo: group.name,
    pases: String(group.passes),
    enlace: group.link,
    evento: event.name,
    fecha_limite: deadlineLabel(event),
    ...(message?.change ? { cambio: message.change } : {}),
  });
  return buildWhatsAppUrl(group.phone, text);
}

/** Grupo ficticio para la vista previa de un mensaje. */
export function sampleValues(event: Pick<EventDTO, "name" | "rsvpDeadlineLocal">): TemplateValues {
  return {
    grupo: "Familia Hernández López",
    pases: "4",
    enlace: new URL("/i/EjemploDeEnlacePersonal1", publicEnv.siteUrl).toString(),
    evento: event.name,
    fecha_limite: deadlineLabel(event),
  };
}

export function publicWhatsAppUrl(event: Pick<EventDTO, "name">, link: string): string {
  return buildWhatsAppUrl(null, publicShareText(event.name, link));
}
