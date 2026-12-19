import type { Metadata } from "next";
import { Suspense } from "react";
import { InlineAlert } from "@/components/ui/inline-alert";
import { LinkButton } from "@/components/ui/link-button";
import { Skeleton } from "@/components/ui/skeleton";
import { createLocation, deleteLocation, updateLocation } from "@/features/events/actions";
import { canEditEvent } from "@/features/events/data/queries";
import {
  deleteBankAccount,
  deleteGiftRegistry,
  deleteMedia,
  deleteScheduleItem,
  publishInvitation,
  registerMedia,
  saveBankAccount,
  saveGiftRegistry,
  saveInvitationDraft,
  saveScheduleItem,
  setCoverMedia,
  setGallery,
  setSectionMedia,
  updateMediaAlt,
} from "@/features/invitation-editor/actions";
import { InvitationEditor } from "@/features/invitation-editor/components/invitation-editor";
import { getEditorData } from "@/features/invitation-editor/data";
import { logPlatformAccess } from "@/lib/auth/platform";

export const metadata: Metadata = { title: "Editor de invitación" };

/** P-09 Editor de invitación (owner/editor; viewer → 404). */
export default function EditorPage({ params }: PageProps<"/app/[orgId]/events/[eventId]/editor">) {
  return (
    <Suspense fallback={<Skeleton className="h-[40rem] w-full" />}>
      <Editor params={params} />
    </Suspense>
  );
}

async function Editor({ params }: Pick<PageProps<"/app/[orgId]/events/[eventId]/editor">, "params">) {
  const { orgId, eventId } = await params;
  const data = await getEditorData(orgId, eventId);
  if (data.access.organization.supportMode) {
    // El editor carga las cuentas bancarias del evento (dato sensible, D-06).
    await logPlatformAccess("support.view_bank_accounts", { organizationId: data.access.organization.id, entity: "events", entityId: data.access.event.id });
  }
  const org = data.access.organization.id;
  const base = `/app/${org}/events/${data.access.event.id}`;

  if (!canEditEvent(data.access)) {
    return <InlineAlert tone="info" title="Este evento está archivado y su invitación ya no se puede editar." />;
  }
  if (!data.access.event.templateId) {
    return (
      <InlineAlert
        tone="info"
        title="Primero elige el diseño de tu invitación."
        action={
          <LinkButton href={`${base}/template`} size="sm" variant="primary">
            Elegir diseño
          </LinkButton>
        }
      />
    );
  }

  return (
    <InvitationEditor
      data={data}
      previewSrc={`/preview/${org}/${data.access.event.id}?embed=1`}
      actions={{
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
        locations: {
          create: createLocation.bind(null, org),
          update: updateLocation.bind(null, org),
          remove: deleteLocation.bind(null, org),
        },
      }}
    />
  );
}
