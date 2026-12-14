import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { LinkButton } from "@/components/ui/link-button";
import { cn } from "@/lib/utils/cn";
import { ACTIVITY_FILTERS, type ActivityDay, type ActivityFilter, type ResponseSource } from "../domain/activity";

const SOURCE_BADGE: Record<ResponseSource, string | null> = {
  guest: null,
  organizer: "Registrado por el equipo",
  open_rsvp: "Confirmación abierta",
};

/**
 * P-14 Respuestas: filtros como enlaces (funcionan sin JavaScript y se pueden
 * compartir), tarjetas por día y "Ver más". Server Component.
 */
export function ResponseFeed({
  days,
  filter,
  counts,
  pageHref,
  groupHref,
  shown,
  total,
  nextLimit,
}: {
  days: ActivityDay[];
  filter: ActivityFilter;
  counts: Record<ActivityFilter, number>;
  /** URL de la página con los parámetros indicados. */
  pageHref: (params: { filtro?: ActivityFilter; mostrar?: number }) => string;
  groupHref: (groupId: string) => string;
  shown: number;
  total: number;
  nextLimit: number | null;
}) {
  return (
    <div className="flex flex-col gap-4">
      <nav aria-label="Filtrar respuestas" className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
        {ACTIVITY_FILTERS.map((item) => {
          const selected = item.id === filter;
          return (
            <Link
              key={item.id}
              href={pageHref({ filtro: item.id })}
              aria-current={selected ? "true" : undefined}
              scroll={false}
              className={cn(
                "inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3 text-body-sm font-semibold whitespace-nowrap",
                selected ? "border-primary bg-primary text-white" : "border-line-strong bg-surface text-ink hover:bg-paper",
              )}
            >
              {item.label} <span className={selected ? "text-white/80" : "text-ink-muted"}>{counts[item.id]}</span>
            </Link>
          );
        })}
      </nav>

      {total === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed border-line-strong bg-surface px-6 py-10 text-center">
          <p className="font-semibold text-ink">Ninguna respuesta coincide</p>
          <LinkButton href={pageHref({})} size="sm">
            Ver todas
          </LinkButton>
        </div>
      ) : (
        <div className="flex flex-col gap-6" data-testid="response-feed">
          {days.map((day) => (
            <section key={day.key} aria-labelledby={`day-${day.key}`} className="flex flex-col gap-3">
              <h3 id={`day-${day.key}`} className="text-caption font-semibold tracking-wide text-ink-muted uppercase">
                {day.label}
              </h3>
              <ul className="flex flex-col gap-3">
                {day.entries.map((entry) => (
                  <li key={entry.id}>
                    <Card padding="none" className="flex flex-col gap-2 p-4 sm:p-5" data-testid="response-card">
                      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                        <p className="text-body">
                          <Link href={groupHref(entry.groupId)} className="font-semibold text-primary underline-offset-4 hover:underline">
                            {entry.groupName}
                          </Link>{" "}
                          <span className="text-ink">· {entry.summary}</span>
                        </p>
                        <time dateTime={entry.createdAt} className="text-body-sm text-ink-muted tabular-nums">
                          {entry.time}
                        </time>
                      </div>
                      {entry.isUpdate || SOURCE_BADGE[entry.source] ? (
                        <div className="flex flex-wrap gap-2">
                          {entry.isUpdate ? <Badge tone="info">Modificó su respuesta</Badge> : null}
                          {SOURCE_BADGE[entry.source] ? <Badge>{SOURCE_BADGE[entry.source]}</Badge> : null}
                        </div>
                      ) : null}
                      {entry.message ? (
                        <blockquote className="border-l-2 border-champagne pl-3 text-body whitespace-pre-line text-ink">
                          “{entry.message}”
                        </blockquote>
                      ) : null}
                      {entry.dietary.length ? (
                        <ul className="flex flex-col text-body-sm text-ink-muted" aria-label="Restricciones alimentarias">
                          {entry.dietary.map((person, index) => (
                            <li key={`${person.name}-${index}`}>
                              <span className="font-semibold text-ink">{person.name}:</span> {person.notes}
                            </li>
                          ))}
                        </ul>
                      ) : null}
                    </Card>
                  </li>
                ))}
              </ul>
            </section>
          ))}
          <p className="text-body-sm text-ink-muted" aria-live="polite">
            Mostrando {shown} de {total}
          </p>
          {nextLimit ? (
            <LinkButton href={pageHref({ filtro: filter, mostrar: nextLimit })} scroll={false} className="self-center">
              Ver más
            </LinkButton>
          ) : null}
        </div>
      )}
    </div>
  );
}
