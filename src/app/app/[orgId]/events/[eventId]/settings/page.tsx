import type { Metadata } from "next";
import Link from "next/link";
import { type ReactNode, Suspense } from "react";
import { Card } from "@/components/ui/card";
import { InlineAlert } from "@/components/ui/inline-alert";
import { Skeleton } from "@/components/ui/skeleton";
import {
  changeEventStatus,
  createLocation,
  deleteEvent,
  deleteLocation,
  updateEventGeneral,
  updateLocation,
  updateRsvpDeadline,
} from "@/features/events/actions";
import { DeleteEventAction } from "@/features/events/components/delete-event";
import { EventGeneralForm, RsvpDeadlineForm } from "@/features/events/components/event-forms";
import { LocationsManager } from "@/features/events/components/locations-manager";
import { ArchiveEventAction, PublicationActions } from "@/features/events/components/status-actions";
import { canEditEvent, getEventDetail, requireEventAccess } from "@/features/events/data/queries";
import { SUGGESTED_TIMEZONES, timezoneLabel } from "@/features/events/domain/datetime";
import { hasRole } from "@/features/organizations/data/queries";
import { updateWhatsappTemplate } from "@/features/sharing/actions";
import { TemplateEditor } from "@/features/sharing/components/template-editor";
import { deadlineLabel, eventTemplate } from "@/features/sharing/share";
import { publicEnv } from "@/lib/env";
import { getTemplate } from "@/templates/registry";

export const metadata: Metadata = { title: "Ajustes del evento" };

/** P-15 Ajustes del evento (owner/editor). */
export default function EventSettingsPage({ params }: PageProps<"/app/[orgId]/events/[eventId]/settings">) {
  return (
    <Suspense fallback={<Skeleton className="h-[40rem] w-full" />}>
      <EventSettings params={params} />
    </Suspense>
  );
}

async function EventSettings({ params }: Pick<PageProps<"/app/[orgId]/events/[eventId]/settings">, "params">) {
  const { orgId, eventId } = await params;
  // Un viewer no tiene ajustes: 404.
  const access = await requireEventAccess(orgId, eventId, ["owner", "editor"]);
  const detail = await getEventDetail(access);
  const orgIdVerified = access.organization.id;
  const editable = canEditEvent(access);
  const isOwner = hasRole(access.organization, ["owner"]);
  const suggested = new Set(SUGGESTED_TIMEZONES.map((zone) => zone.id));
  const allTimezones = Intl.supportedValuesOf("timeZone").filter((zone) => !suggested.has(zone));
  const base = `/app/${orgIdVerified}/events/${detail.id}`;

  const deleteAction = (
    <DeleteEventAction action={deleteEvent.bind(null, orgIdVerified)} eventId={detail.id} eventName={detail.name} />
  );

  if (!editable) {
    return (
      <div className="flex flex-col gap-6">
        <InlineAlert tone="info" title="Este evento está archivado">
          Sus ajustes ya no se pueden modificar.
        </InlineAlert>
        {isOwner ? <DangerZone>{deleteAction}</DangerZone> : null}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <Section id="general" title="General" description="Datos principales de tu evento.">
        <EventGeneralForm
          action={updateEventGeneral.bind(null, orgIdVerified)}
          event={detail}
          slugEditable={!detail.publishedAt}
          siteHost={publicEnv.siteUrl.host}
          allTimezones={allTimezones}
        />
      </Section>

      <Section id="diseno" title="Diseño" description="El estilo base de tu invitación.">
        <p className="text-ink">
          {getTemplate(detail.templateId)?.name ?? <span className="text-ink-muted">Aún no eliges un diseño.</span>}
        </p>
        <Link href={`${base}/template`} className="self-start font-semibold text-primary underline-offset-4 hover:underline">
          {detail.templateId ? "Cambiar diseño" : "Elegir diseño"}
        </Link>
      </Section>

      <Section id="ubicaciones" title="Ubicaciones" description="Lugares de la ceremonia y la recepción. Se necesita al menos una para publicar.">
        <LocationsManager
          eventId={detail.id}
          locations={detail.locations}
          canEdit={editable}
          createAction={createLocation.bind(null, orgIdVerified)}
          updateAction={updateLocation.bind(null, orgIdVerified)}
          deleteAction={deleteLocation.bind(null, orgIdVerified)}
        />
      </Section>

      <Section id="confirmaciones" title="Confirmaciones" description="Hasta cuándo pueden confirmar tus invitados.">
        <RsvpDeadlineForm
          action={updateRsvpDeadline.bind(null, orgIdVerified)}
          event={{ ...detail, timezoneLabel: timezoneLabel(detail.timezone) }}
        />
      </Section>

      <Section
        id="whatsapp"
        title="Mensaje de WhatsApp"
        description="El texto que se prellena al compartir el enlace personal de cada grupo. Tú lo envías desde WhatsApp; no hay envíos automáticos."
      >
        <TemplateEditor
          eventId={detail.id}
          initial={eventTemplate(detail)}
          isDefault={detail.whatsappTemplate === null}
          sample={{
            grupo: "Familia Hernández López",
            pases: "4",
            enlace: new URL("/i/EjemploDeEnlacePersonal1", publicEnv.siteUrl).toString(),
            evento: detail.name,
            fecha_limite: deadlineLabel(detail),
          }}
          action={updateWhatsappTemplate.bind(null, orgIdVerified)}
        />
      </Section>

      <Section id="publicacion" title="Publicación" description="Controla si tus invitados pueden ver la invitación.">
        <PublicationActions
          action={changeEventStatus.bind(null, orgIdVerified)}
          eventId={detail.id}
          version={detail.version}
          status={detail.status}
        />
      </Section>

      {isOwner ? (
        <DangerZone>
          <ArchiveEventAction
            action={changeEventStatus.bind(null, orgIdVerified)}
            eventId={detail.id}
            version={detail.version}
            eventName={detail.name}
          />
          {deleteAction}
        </DangerZone>
      ) : null}
    </div>
  );
}

function DangerZone({ children }: { children: ReactNode }) {
  return (
    <Section id="zona-de-riesgo" title="Zona de riesgo" description="Acciones que no se pueden deshacer." danger>
      {children}
    </Section>
  );
}

function Section({
  id,
  title,
  description,
  danger = false,
  children,
}: {
  id: string;
  title: string;
  description: string;
  danger?: boolean;
  children: ReactNode;
}) {
  return (
    <Card className={`flex scroll-mt-24 flex-col gap-5 ${danger ? "border-danger/40" : ""}`} id={id}>
      <div className="flex flex-col gap-1">
        <h2 className={`text-title font-semibold ${danger ? "text-danger" : "text-ink"}`}>{title}</h2>
        <p className="text-body-sm text-ink-muted">{description}</p>
      </div>
      {children}
    </Card>
  );
}
