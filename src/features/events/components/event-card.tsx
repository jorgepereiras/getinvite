import Link from "next/link";
import { getTemplate, templateSwatches } from "@/templates/registry";
import { type EventDTO } from "../data/queries";
import { daysUntil, formatLocal } from "../domain/datetime";
import { EVENT_TYPE_LABELS } from "../domain/status";
import { EventStatusBadge } from "./event-status-badge";

/** Tarjeta "álbum" de un evento (design-system.md §8.3 EventCard). */
export function EventCard({ event, href }: { event: EventDTO; href: string }) {
  const days = daysUntil(event.startsAt);
  const template = getTemplate(event.templateId);
  const swatches = template ? templateSwatches(template) : ["#F1E7EE", "#E3DDD4", "#C6A15B", "#4B2142"];

  return (
    <Link
      href={href}
      className="group flex h-full flex-col overflow-hidden rounded-xl border border-line bg-surface shadow-sm transition-shadow hover:shadow-md"
    >
      <div className="relative flex aspect-[4/3] items-end p-4" aria-hidden="true">
        <div className="absolute inset-0 flex">
          {swatches.map((color) => (
            <span key={color} className="flex-1" style={{ backgroundColor: color }} />
          ))}
        </div>
        <span className="relative rounded-sm bg-surface/90 px-2 py-1 text-caption font-semibold text-ink">
          {EVENT_TYPE_LABELS[event.type]}
        </span>
      </div>
      <div className="flex flex-1 flex-col gap-2 p-5">
        <EventStatusBadge status={event.status} />
        <h3 className="font-display text-title font-medium text-ink group-hover:text-primary">{event.name}</h3>
        <p className="text-body-sm text-ink-muted first-letter:uppercase">{formatLocal(event.startsAtLocal)}</p>
        <p className="mt-auto text-body-sm font-medium text-ink">
          {days > 1 ? `Faltan ${days} días` : days === 1 ? "¡Es mañana!" : days === 0 ? "¡Es hoy!" : "Realizado"}
        </p>
      </div>
    </Link>
  );
}
