import Link from "next/link";
import { type ReactNode } from "react";
import { Card } from "@/components/ui/card";
import { LinkButton } from "@/components/ui/link-button";
import { type EventDashboard } from "../data";

const SOURCE: Record<EventDashboard["recent"][number]["source"], string> = {
  guest: "respondió",
  organizer: "registrado por el equipo",
  open_rsvp: "confirmación abierta",
};
const dateFormat = new Intl.DateTimeFormat("es-MX", { dateStyle: "medium", timeStyle: "short" });

/** P-08 Dashboard del evento (F-16). Cada indicador lleva a la lista ya filtrada. */
export function EventDashboardPanel({
  data,
  guestsHref,
  responsesHref,
  messagesHref,
  canEdit,
  daysToDeadline,
}: {
  data: EventDashboard;
  guestsHref: string;
  /** P-14 Confirmaciones (actividad completa). */
  responsesHref: string;
  /** Mensajes → Recordatorio (MP+3). */
  messagesHref: string;
  canEdit: boolean;
  daysToDeadline: number | null;
}) {
  if (data.groups === 0) {
    return (
      <Card className="flex flex-col items-start gap-3">
        <h2 className="text-title font-semibold text-ink">Confirmaciones</h2>
        <p className="text-body-sm text-ink-muted">Aún no hay invitados. Cuando los agregues, aquí verás quién confirmó.</p>
        {canEdit ? (
          <LinkButton href={guestsHref} size="sm" variant="primary">
            Agrega invitados
          </LinkButton>
        ) : null}
      </Card>
    );
  }

  const progress = data.passes ? Math.round((data.attending / data.passes) * 100) : 0;
  return (
    <Card className="flex flex-col gap-5" data-testid="event-dashboard">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-title font-semibold text-ink">Confirmaciones</h2>
        <span className="text-body-sm text-ink-muted">
          {data.responseRate}% de grupos respondió
          {daysToDeadline !== null ? (daysToDeadline > 0 ? ` · faltan ${daysToDeadline} días para la fecha límite` : " · confirmación cerrada") : ""}
        </span>
      </div>

      {data.openRsvpPending > 0 ? (
        // RN-70: las respuestas del enlace general no suman hasta aprobarlas.
        <Link
          href={`${responsesHref}?tab=review`}
          className="flex items-center justify-between gap-3 rounded-md bg-warning-soft px-4 py-3 text-body-sm font-semibold text-warning underline-offset-4 hover:underline"
          data-testid="open-rsvp-pending"
        >
          <span>
            {data.openRsvpPending} {data.openRsvpPending === 1 ? "respuesta por revisar" : "respuestas por revisar"} del enlace general
          </span>
          <span aria-hidden="true">→</span>
        </Link>
      ) : null}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Metric label="Personas confirmadas" value={data.attending} hint={`de ${data.passes} pases`} href={`${guestsHref}?estado=responded`} />
        <Metric label="No asisten" value={data.declined} />
        <Metric label="Pendientes" value={data.pending} href={`${guestsHref}?estado=no_response`} />
        <Metric label="Pases sin usar" value={data.unusedPasses} hint="en grupos que respondieron" />
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-surface-sunken" aria-hidden="true">
        <div className="h-full bg-success" style={{ width: `${progress}%` }} />
      </div>

      <dl className="grid gap-x-6 gap-y-2 text-body-sm sm:grid-cols-2">
        <Row label="Grupos sin respuesta">
          <Link href={`${guestsHref}?estado=no_response`} className="font-semibold text-primary underline-offset-4 hover:underline">
            {data.byState.noResponse}
          </Link>
        </Row>
        <Row label="Grupos con respuesta parcial">
          <Link href={`${guestsHref}?estado=partial`} className="font-semibold text-primary underline-offset-4 hover:underline">
            {data.byState.partial}
          </Link>
        </Row>
        <Row label="Grupos que respondieron">{data.byState.responded}</Row>
        <Row label="Enlaces enviados">
          {data.sent} de {data.groups}
        </Row>
        <Row label="Enlaces abiertos">
          <Link href={`${guestsHref}?estado=not_opened`} className="font-semibold text-primary underline-offset-4 hover:underline">
            {data.opened} de {data.groups}
          </Link>
        </Row>
        <Row label="Niños/as confirmados">{data.childrenAttending}</Row>
        {data.entered > 0 ? (
          <Row label="Ya entraron al evento">{data.entered}</Row>
        ) : null}
      </dl>

      {canEdit && data.sent > 0 && data.byState.noResponse + data.byState.partial > 0 ? (
        <LinkButton href={messagesHref} size="sm" className="self-start">
          Enviar recordatorios
        </LinkButton>
      ) : null}

      {data.byLabel.length > 1 || data.byLabel[0]?.label !== "Sin etiqueta" ? (
        <div className="flex flex-col gap-2">
          <h3 className="text-body-sm font-semibold text-ink">Por etiqueta</h3>
          <ul className="flex flex-col gap-1 text-body-sm">
            {data.byLabel.map((row) => (
              <li key={row.label} className="flex justify-between gap-3">
                <span>{row.label}</span>
                <span className="text-ink-muted">
                  {row.attending} de {row.passes}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <div className="flex flex-col gap-2">
        <div className="flex items-baseline justify-between gap-3">
          <h3 className="text-body-sm font-semibold text-ink">Actividad reciente</h3>
          {data.recent.length > 0 ? (
            <Link href={responsesHref} className="text-body-sm font-semibold text-primary underline-offset-4 hover:underline">
              Ver todas
            </Link>
          ) : null}
        </div>
        {data.recent.length === 0 ? (
          <p className="text-body-sm text-ink-muted">Aún no hay respuestas.</p>
        ) : (
          <ul className="flex flex-col gap-2 text-body-sm" data-testid="recent-activity">
            {data.recent.map((entry) => (
              <li key={entry.id} className="flex flex-col">
                <span>
                  <Link href={`${guestsHref}/${entry.groupId}`} className="font-semibold text-primary underline-offset-4 hover:underline">
                    {entry.groupName}
                  </Link>{" "}
                  {SOURCE[entry.source]} · {entry.attending} asisten, {entry.declined} no
                </span>
                <span className="text-caption text-ink-muted">{dateFormat.format(new Date(entry.createdAt))}</span>
                {entry.message ? <span className="text-ink-muted">“{entry.message}”</span> : null}
              </li>
            ))}
          </ul>
        )}
      </div>
    </Card>
  );
}

function Metric({ label, value, hint, href }: { label: string; value: number; hint?: string; href?: string }) {
  const body = (
    <>
      <span className="block text-caption text-ink-muted">{label}</span>
      <span className="block text-display-md font-semibold text-ink">{value}</span>
      {hint ? <span className="block text-caption text-ink-muted">{hint}</span> : null}
    </>
  );
  return (
    <div className="rounded-md bg-surface-sunken p-3">
      {href ? (
        <Link href={href} className="block hover:text-primary">
          {body}
        </Link>
      ) : (
        body
      )}
    </div>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="text-ink-muted">{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}
