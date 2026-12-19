import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import {
  changeEventStatus,
  createLocation,
  deleteLocation,
  updateEventGeneral,
  updateLocation,
  updateRsvpDeadline,
} from "@/features/events/actions";
import { canEditEvent } from "@/features/events/data/queries";
import { SUGGESTED_TIMEZONES, timezoneLabel } from "@/features/events/domain/datetime";
import {
  deleteBankAccount,
  deleteGiftRegistry,
  deleteLodging,
  deleteMedia,
  deletePerson,
  deleteScheduleItem,
  publishInvitation,
  registerMedia,
  saveBankAccount,
  saveGiftRegistry,
  saveInvitationDraft,
  saveLodging,
  savePerson,
  saveScheduleItem,
  setCoverMedia,
  setGallery,
  setInvitationTemplate,
  setPeopleOrder,
  setSectionMedia,
  updateMediaAlt,
} from "@/features/invitation-editor/actions";
import { InvitationEditor } from "@/features/invitation-editor/components/invitation-editor";
import { getEditorData } from "@/features/invitation-editor/data";
import { updateWhatsappTemplate } from "@/features/sharing/actions";
import { deadlineLabel, eventTemplate } from "@/features/sharing/share";
import { logPlatformAccess } from "@/lib/auth/platform";
import { publicEnv } from "@/lib/env";
import { templateFontClassName } from "@/templates/fonts";
import { templatesFor } from "@/templates/registry";

export const metadata: Metadata = { title: "Editor de invitación" };

/**
 * P-09 Editor de invitación (owner/editor; viewer → 404), a pantalla completa.
 * Está en el grupo (editor) para no heredar el menú lateral ni el encabezado del
 * evento; la dirección no cambia. El acceso se verifica aquí (getEditorData).
 */
export default function EditorPage({ params }: PageProps<"/app/[orgId]/events/[eventId]/editor">) {
  return (
    <Suspense fallback={<EditorSkeleton />}>
      <Editor params={params} />
    </Suspense>
  );
}

async function Editor({ params }: Pick<PageProps<"/app/[orgId]/events/[eventId]/editor">, "params">) {
  const { orgId, eventId } = await params;
  const data = await getEditorData(orgId, eventId);
  const { organization, event } = data.access;
  if (organization.supportMode) {
    await logPlatformAccess("support.view", { organizationId: organization.id });
    // El editor carga las cuentas bancarias del evento (dato sensible, D-06).
    await logPlatformAccess("support.view_bank_accounts", { organizationId: data.access.organization.id, entity: "events", entityId: data.access.event.id });
  }
  const org = organization.id;
  const base = `/app/${org}/events/${event.id}`;
  if (!canEditEvent(data.access)) redirect(base); // Archivado: el resumen lo explica.
  if (!event.templateId) redirect(`${base}/template`);

  const suggested = new Set(SUGGESTED_TIMEZONES.map((zone) => zone.id));
  return (
    <>
      {organization.supportMode ? (
        <div role="status" className="flex flex-wrap items-center justify-between gap-2 bg-warning px-4 py-2 text-body-sm font-semibold text-white">
          <span>Modo soporte · estás viendo “{organization.name}”. Tus cambios quedan registrados.</span>
          <Link href="/admin/organizations" className="underline underline-offset-4">
            Volver a Administración
          </Link>
        </div>
      ) : null}
      <InvitationEditor
        data={data}
        eventHref={base}
        previewSrc={`/preview/${org}/${event.id}?embed=1`}
        fontClassName={templatesFor(event.type).map(templateFontClassName).join(" ")}
        settings={{
          siteHost: publicEnv.siteUrl.host,
          publicUrl: new URL(`/e/${event.slug}`, publicEnv.siteUrl).toString(),
          allTimezones: Intl.supportedValuesOf("timeZone").filter((zone) => !suggested.has(zone)),
          timezoneLabel: timezoneLabel(event.timezone),
          whatsapp: {
            initial: eventTemplate(event),
            isDefault: event.whatsappTemplate === null,
            sample: {
              grupo: "Familia Hernández López",
              pases: "4",
              enlace: new URL("/i/EjemploDeEnlacePersonal1", publicEnv.siteUrl).toString(),
              evento: event.name,
              fecha_limite: deadlineLabel(event),
            },
          },
          actions: {
            general: updateEventGeneral.bind(null, org),
            rsvp: updateRsvpDeadline.bind(null, org),
            whatsapp: updateWhatsappTemplate.bind(null, org),
            status: changeEventStatus.bind(null, org),
          },
        }}
        actions={{
          setTemplate: setInvitationTemplate.bind(null, org),
          save: saveInvitationDraft.bind(null, org),
          publish: publishInvitation.bind(null, org),
          media: {
            register: registerMedia.bind(null, org),
            setCover: setCoverMedia.bind(null, org),
            setGallery: setGallery.bind(null, org),
            setSection: setSectionMedia.bind(null, org),
            updateAlt: updateMediaAlt.bind(null, org),
            remove: deleteMedia.bind(null, org),
          },
          schedule: { save: saveScheduleItem.bind(null, org), remove: deleteScheduleItem.bind(null, org) },
          gifts: {
            saveRegistry: saveGiftRegistry.bind(null, org),
            removeRegistry: deleteGiftRegistry.bind(null, org),
            saveAccount: saveBankAccount.bind(null, org),
            removeAccount: deleteBankAccount.bind(null, org),
          },
          people: { save: savePerson.bind(null, org), remove: deletePerson.bind(null, org), reorder: setPeopleOrder.bind(null, org) },
          lodgings: { save: saveLodging.bind(null, org), remove: deleteLodging.bind(null, org) },
          locations: {
            create: createLocation.bind(null, org),
            update: updateLocation.bind(null, org),
            remove: deleteLocation.bind(null, org),
          },
        }}
      />
    </>
  );
}

function EditorSkeleton() {
  return (
    <div className="flex h-dvh flex-col gap-4 p-4" aria-busy="true" aria-label="Cargando el editor">
      <Skeleton className="h-12 w-full" />
      <div className="grid flex-1 gap-4 lg:grid-cols-[27rem_1fr]">
        <Skeleton className="h-full w-full" />
        <Skeleton className="hidden h-full w-full lg:block" />
      </div>
    </div>
  );
}
