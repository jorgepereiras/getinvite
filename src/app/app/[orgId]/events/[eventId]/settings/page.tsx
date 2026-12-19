import type { Metadata } from "next";
import { Suspense } from "react";
import { Card } from "@/components/ui/card";
import { InlineAlert } from "@/components/ui/inline-alert";
import { LinkButton } from "@/components/ui/link-button";
import { Skeleton } from "@/components/ui/skeleton";
import { changeEventStatus, deleteEvent } from "@/features/events/actions";
import { DeleteEventAction } from "@/features/events/components/delete-event";
import { ArchiveEventAction } from "@/features/events/components/status-actions";
import { canEditEvent, requireEventAccess } from "@/features/events/data/queries";
import { hasRole } from "@/features/organizations/data/queries";

export const metadata: Metadata = { title: "Administrar evento" };

/**
 * P-15 Administrar el evento: archivar y eliminar (owner). Los datos y reglas
 * del evento están en el editor, en Ajustes (ADR-036).
 */
export default function EventSettingsPage({ params }: PageProps<"/app/[orgId]/events/[eventId]/settings">) {
  return (
    <Suspense fallback={<Skeleton className="h-80 w-full" />}>
      <EventSettings params={params} />
    </Suspense>
  );
}

async function EventSettings({ params }: Pick<PageProps<"/app/[orgId]/events/[eventId]/settings">, "params">) {
  const { orgId, eventId } = await params;
  // Un viewer no tiene ajustes: 404.
  const { organization, event } = await requireEventAccess(orgId, eventId, ["owner", "editor"]);
  const editable = canEditEvent({ organization, event });

  return (
    <div className="flex flex-col gap-6">
      {editable ? (
        <InlineAlert
          tone="info"
          title="La fecha, las confirmaciones y el enlace están en tu invitación"
          action={
            <LinkButton href={`/app/${organization.id}/events/${event.id}/editor?vista=ajustes`} size="sm" variant="secondary">
              Abrir Ajustes
            </LinkButton>
          }
        />
      ) : (
        <InlineAlert tone="info" title="Este evento está archivado">
          Sus ajustes ya no se pueden modificar.
        </InlineAlert>
      )}
      {hasRole(organization, ["owner"]) ? (
        <Card className="flex flex-col gap-5 border-danger/40" id="zona-de-riesgo">
          <div className="flex flex-col gap-1">
            <h2 className="text-title font-semibold text-danger">Zona de riesgo</h2>
            <p className="text-body-sm text-ink-muted">Acciones que no se pueden deshacer.</p>
          </div>
          {editable ? (
            <ArchiveEventAction
              action={changeEventStatus.bind(null, organization.id)}
              eventId={event.id}
              version={event.version}
              eventName={event.name}
            />
          ) : null}
          <DeleteEventAction action={deleteEvent.bind(null, organization.id)} eventId={event.id} eventName={event.name} />
        </Card>
      ) : null}
    </div>
  );
}
