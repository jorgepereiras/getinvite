import type { Metadata } from "next";
import { Suspense } from "react";
import { EmptyState } from "@/components/ui/empty-state";
import { InlineAlert } from "@/components/ui/inline-alert";
import { LinkButton } from "@/components/ui/link-button";
import { Skeleton } from "@/components/ui/skeleton";
import { canEditEvent, requireEventAccess } from "@/features/events/data/queries";
import { markGroupSent } from "@/features/guests/actions";
import { GuestList } from "@/features/guests/components/guest-list";
import { getGuestList } from "@/features/guests/data";
import { plural } from "@/features/guests/domain/labels";
import { logPlatformAccess } from "@/lib/auth/platform";

export const metadata: Metadata = { title: "Invitados" };

/** P-11 Invitados: owner/editor gestionan; viewer consulta. */
export default function GuestsPage({ params, searchParams }: PageProps<"/app/[orgId]/events/[eventId]/guests">) {
  return (
    <Suspense fallback={<GuestsSkeleton />}>
      <Guests params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function Guests({ params, searchParams }: Pick<PageProps<"/app/[orgId]/events/[eventId]/guests">, "params" | "searchParams">) {
  const { orgId, eventId } = await params;
  const { estado } = await searchParams;
  const access = await requireEventAccess(orgId, eventId);
  if (access.organization.supportMode) {
    await logPlatformAccess("support.view_guests", { organizationId: access.organization.id, entity: "events", entityId: access.event.id });
  }
  const data = await getGuestList(access);
  const canEdit = canEditEvent(access);
  const base = `/app/${access.organization.id}/events/${access.event.id}/guests`;
  const { totals } = data;

  return (
    <section className="flex flex-col gap-5" aria-labelledby="guests-title">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 id="guests-title" className="font-display text-display-md font-medium text-ink">
            Invitados
          </h2>
          <p className="text-body-sm text-ink-muted" data-testid="guest-totals">
            {plural(totals.groups, "grupo", "grupos")} · {plural(totals.passes, "pase", "pases")} · {plural(totals.named, "invitado con nombre", "invitados con nombre")} ·{" "}
            {totals.attending} confirmados · {totals.declined} no asisten · {totals.pending} pendientes
          </p>
        </div>
        {canEdit && totals.groups > 0 ? (
          <div className="flex flex-wrap gap-2">
            <LinkButton href={`${base}/import`} size="sm">
              Importar CSV
            </LinkButton>
            <LinkButton href={`${base}/new`} size="sm" variant="primary">
              + Agregar grupo
            </LinkButton>
          </div>
        ) : null}
      </div>

      {access.event.status === "archived" ? <InlineAlert tone="info" title="Evento archivado: la lista es de solo lectura." /> : null}
      {canEdit && totals.passes >= 1000 ? <InlineAlert tone="warning" title="Llegaste al máximo de 1000 pases para este evento." /> : null}

      {totals.groups === 0 ? (
        <EmptyState
          title={canEdit ? "Agrega a tus invitados" : "Aún no hay invitados"}
          description={
            canEdit
              ? "Crea grupos familiares o invitaciones individuales, con sus pases y un enlace personal para cada uno."
              : "Cuando los organizadores agreguen invitados, aparecerán aquí."
          }
          action={
            canEdit ? (
              <div className="flex flex-wrap justify-center gap-3">
                <LinkButton href={`${base}/new`} variant="primary">
                  Agregar un grupo
                </LinkButton>
                <LinkButton href={`${base}/import`}>Importar desde Excel (CSV)</LinkButton>
              </div>
            ) : null
          }
        />
      ) : (
        <GuestList
          data={data}
          baseHref={base}
          initialFilter={typeof estado === "string" ? estado : undefined}
          markSent={canEdit ? markGroupSent.bind(null, access.organization.id) : undefined}
        />
      )}
    </section>
  );
}

function GuestsSkeleton() {
  return (
    <div className="flex flex-col gap-3" aria-hidden="true">
      <Skeleton className="h-10 w-48" />
      <Skeleton className="h-12 w-full" />
      {Array.from({ length: 8 }, (_, index) => (
        <Skeleton key={index} className="h-24 w-full" />
      ))}
    </div>
  );
}
