import type { Metadata } from "next";
import Link from "next/link";
import { type ReactNode, Suspense } from "react";
import { Card } from "@/components/ui/card";
import { CheckCircleIcon, MapPinIcon } from "@/components/ui/icons";
import { InlineAlert } from "@/components/ui/inline-alert";
import { Skeleton } from "@/components/ui/skeleton";
import { changeEventStatus } from "@/features/events/actions";
import { PublicationActions } from "@/features/events/components/status-actions";
import { canEditEvent, getEventDetail, requireEventAccess } from "@/features/events/data/queries";
import { daysUntil, formatLocal, timezoneLabel } from "@/features/events/domain/datetime";
import { publishChecklist, REQUIREMENT_LABELS, type PublishRequirement } from "@/features/events/domain/status";
import { publicEnv } from "@/lib/env";
import { CopyLinkButton } from "@/features/guests/components/copy-link-button";
import { QrPreview, WhatsAppButton } from "@/features/sharing/components/share-controls";
import { publicWhatsAppUrl } from "@/features/sharing/share";
import { EventDashboardPanel } from "@/features/stats/components/event-dashboard";
import { getEventDashboard } from "@/features/stats/data";
import { getTemplate } from "@/templates/registry";

export const metadata: Metadata = { title: "Resumen del evento" };

/** P-08 Resumen (vista general) con el dashboard de confirmaciones (F-16). */
export default function EventOverviewPage({ params }: PageProps<"/app/[orgId]/events/[eventId]">) {
  return (
    <Suspense fallback={<OverviewSkeleton />}>
      <EventOverview params={params} />
    </Suspense>
  );
}

async function EventOverview({ params }: Pick<PageProps<"/app/[orgId]/events/[eventId]">, "params">) {
  const { orgId, eventId } = await params;
  const access = await requireEventAccess(orgId, eventId);
  const [detail, dashboard] = await Promise.all([getEventDetail(access), getEventDashboard(access)]);
  const editable = canEditEvent(access);
  const base = `/app/${access.organization.id}/events/${detail.id}`;
  const checklist = publishChecklist({
    templateId: detail.templateId,
    locationsCount: detail.locations.length,
    rsvpDeadline: detail.rsvpDeadline,
    rsvpSectionVisible: detail.rsvpSectionVisible,
    enablementActive: detail.enablement.active,
  });
  const fixLinks: Record<PublishRequirement, string | null> = {
    template: `${base}/template`,
    location: `${base}/editor?parte=location`,
    rsvp_deadline: `${base}/editor?ajuste=confirmaciones`,
    enablement: null,
  };
  const done = checklist.filter((item) => item.done).length;
  const rsvpClosed = detail.rsvpDeadline ? new Date(detail.rsvpDeadline) <= new Date() : false;
  const daysToDeadline = detail.rsvpDeadline ? daysUntil(detail.rsvpDeadline) : null;
  const publicUrl = new URL(`/e/${detail.slug}`, publicEnv.siteUrl).toString();

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_minmax(0,22rem)]">
      <div className="flex flex-col gap-6">
        {detail.status === "archived" ? (
          <InlineAlert tone="info" title="Evento archivado">
            Está en solo lectura y su invitación no está disponible.
          </InlineAlert>
        ) : null}
        {detail.status === "paused" ? (
          <InlineAlert tone="warning" title="Invitación en pausa">
            Tus invitados no pueden verla. Reanúdala cuando quieras.
          </InlineAlert>
        ) : null}

        <EventDashboardPanel data={dashboard} guestsHref={`${base}/guests`} responsesHref={`${base}/responses`} messagesHref={`${base}/messages?tipo=recordatorio`} canEdit={editable} daysToDeadline={daysToDeadline} />

        <Card className="flex flex-col gap-5">
          <h2 className="text-title font-semibold text-ink">Detalles</h2>
          <dl className="grid gap-4 sm:grid-cols-2">
            <Detail label="Fecha y hora">
              <span className="first-letter:uppercase">{formatLocal(detail.startsAtLocal)}</span>
              <span className="block text-body-sm text-ink-muted">Hora de {timezoneLabel(detail.timezone)}</span>
            </Detail>
            <Detail label="Fecha límite para confirmar">
              {detail.rsvpDeadlineLocal ? (
                <>
                  <span className="first-letter:uppercase">{formatLocal(detail.rsvpDeadlineLocal)}</span>
                  {rsvpClosed ? <span className="block text-body-sm text-warning">Confirmación cerrada</span> : null}
                </>
              ) : (
                <span className="text-ink-muted">Sin definir</span>
              )}
            </Detail>
            <Detail label="Enlace de la invitación">
              <span className="break-all">
                {publicEnv.siteUrl.host}/e/{detail.slug}
              </span>
              <span className="block text-body-sm text-ink-muted">
                {detail.status === "published" ? "Publicado" : "Disponible al publicar"}
              </span>
            </Detail>
            <Detail label="Diseño">
              {getTemplate(detail.templateId)?.name ?? <span className="text-ink-muted">Sin elegir</span>}
            </Detail>
          </dl>
          {detail.description ? (
            <div className="rounded-md bg-surface-sunken p-4">
              <p className="text-body-sm font-semibold text-ink">Descripción interna</p>
              <p className="text-body-sm whitespace-pre-line text-ink-muted">{detail.description}</p>
            </div>
          ) : null}
        </Card>

        <Card className="flex flex-col gap-4">
          <h2 className="text-title font-semibold text-ink">Ubicaciones</h2>
          {detail.locations.length === 0 ? (
            <p className="text-body-sm text-ink-muted">
              Aún no hay ubicaciones.{" "}
              {editable ? (
                <Link href={`${base}/editor?parte=location`} className="font-semibold text-primary underline-offset-4 hover:underline">
                  Agregar ubicación
                </Link>
              ) : null}
            </p>
          ) : (
            <ul className="flex flex-col gap-3">
              {detail.locations.map((location) => (
                <li key={location.id} className="flex gap-3">
                  <MapPinIcon className="mt-0.5 shrink-0 text-champagne" />
                  <span>
                    <span className="block font-semibold text-ink">{location.name}</span>
                    <span className="block text-body-sm text-ink-muted">{location.address}</span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      {detail.status !== "archived" ? (
        <aside className="flex flex-col gap-6">
          <Card className="flex flex-col gap-3" data-testid="public-share">
            <h2 className="text-title font-semibold text-ink">Compartir invitación</h2>
            <p className="text-body-sm text-ink-muted">
              Enlace general (sin confirmación personalizada). Para que cada grupo confirme, comparte su enlace personal desde Invitados.
            </p>
            <p className="rounded-md bg-surface-sunken px-3 py-2 font-mono text-body-sm break-all text-ink">{publicUrl}</p>
            <div className="flex flex-wrap gap-2">
              <CopyLinkButton link={publicUrl} label="Copiar enlace general" />
              <WhatsAppButton href={publicWhatsAppUrl(detail, publicUrl)} label="WhatsApp" ariaLabel="Compartir el enlace general por WhatsApp" />
            </div>
            <QrPreview src={`${base}/qr`} label="Código QR del enlace general" />
            {detail.status !== "published" ? (
              <p className="text-caption text-warning">El enlace y el QR funcionarán cuando publiques la invitación.</p>
            ) : null}
          </Card>

          <Card className="flex flex-col gap-4">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-title font-semibold text-ink">Próximos pasos</h2>
              <span className="text-body-sm font-semibold text-ink-muted">
                {done}/{checklist.length}
              </span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-surface-sunken" aria-hidden="true">
              <div className="h-full bg-champagne" style={{ width: `${(done / checklist.length) * 100}%` }} />
            </div>
            <ul className="flex flex-col gap-3">
              {checklist.map((item) => {
                const href = fixLinks[item.requirement];
                return (
                  <li key={item.requirement} className="flex items-start gap-3">
                    {item.done ? (
                      <CheckCircleIcon className="mt-0.5 shrink-0 text-success" />
                    ) : (
                      <span aria-hidden="true" className="mt-1 size-4 shrink-0 rounded-full border-2 border-line-strong" />
                    )}
                    <span className="flex flex-col">
                      <span className={item.done ? "text-ink-muted line-through" : "text-ink"}>
                        <span className="sr-only">{item.done ? "Completado: " : "Pendiente: "}</span>
                        {REQUIREMENT_LABELS[item.requirement]}
                      </span>
                      {!item.done && href && editable ? (
                        <Link href={href} className="text-body-sm font-semibold text-primary underline-offset-4 hover:underline">
                          Completar
                        </Link>
                      ) : null}
                      {!item.done && item.requirement === "enablement" ? (
                        <span className="text-body-sm text-ink-muted">
                          Contáctanos para activar tu evento; después podrás publicarlo.
                        </span>
                      ) : null}
                    </span>
                  </li>
                );
              })}
            </ul>
          </Card>

          {editable ? (
            <Card className="flex flex-col gap-4">
              <h2 className="text-title font-semibold text-ink">Publicación</h2>
              <PublicationActions
                action={changeEventStatus.bind(null, access.organization.id)}
                eventId={detail.id}
                version={detail.version}
                status={detail.status}
              />
            </Card>
          ) : null}
        </aside>
      ) : null}
    </div>
  );
}

function Detail({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <dt className="text-body-sm font-semibold text-ink-muted">{label}</dt>
      <dd className="text-ink">{children}</dd>
    </div>
  );
}

function OverviewSkeleton() {
  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_22rem]" aria-hidden="true">
      <Skeleton className="h-72 w-full" />
      <Skeleton className="h-72 w-full" />
    </div>
  );
}
